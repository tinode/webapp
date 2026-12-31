// Must be located at the root.
importScripts('https://cdn.jsdelivr.net/npm/firebase@13.5.1/firebase-app-compat.js');
importScripts('https://cdn.jsdelivr.net/npm/firebase@13.5.1/firebase-messaging-compat.js');
importScripts('firebase-init.js');
importScripts('version.js');

const APP_CACHE = 'tinode-app-' + PACKAGE_VERSION;

// Channel to notify the webapp. There is no BroadcastChannel in Safari.
const webAppChannel = (typeof BroadcastChannel == 'function') ?
  new BroadcastChannel('tinode-sw') : null;

// Basic internationalization.
const i18n = {
  'ar': {
    'new_message': "رسالة جديدة",
    'new_chat': "محادثة جديدة",
  },
  'de': {
    'new_message': "Neue Nachricht",
    'new_chat': "Neuer Chat",
  },
  'en': {
    'new_message': "New message",
    'new_chat': "New chat",
  },
  'fr': {
    'new_message': "Nouveau message",
    'new_chat': "Nouvelle conversation",
  },
  'id': {
    'new_message': "Pesan baru",
    'new_chat': "Chat baru",
  },
  'es': {
    'new_message': "Nuevo mensaje",
    'new_chat': "Nueva conversación",
  },
  'it': {
    'new_message': "Nuovo Messaggio",
    'new_chat': "Nuova Chat",
  },
  'ko': {
    'new_message': "새로운 메시지",
    'new_chat': "새로운 채팅",
  },
  'pt': {
    'new_message': "Nova Mensagem",
    'new_chat': "Nova Conversa",
  },
  'ro': {
    'new_message': "Mesaj nou",
    'new_chat': "Chat nou",
  },
  'ru': {
    'new_message': "Новое сообщение",
    'new_chat': "Новый чат",
  },
  'th': {
    'new_message': "ข้อความใหม่",
    'new_chat': "แชทใหม่",
  },
  'uk': {
    'new_message': "Нове повідомлення",
    'new_chat': "Новий чат",
  },
  'vi': {
    'new_message': "Tin nhắn mới",
    'new_chat': "Cuộc trò chuyện mới",
  },
  'zh': {
    'new_message': "新讯息",
    'new_chat': "新聊天",
  },
  'zh-TW': {
    'new_message': "新訊息",
    'new_chat': "新聊天",
  }
};

self.i18nMessage = function (id) {
  if (!id) {
    return null;
  }
  // Choose translations: given something like 'de-CH', try 'de-CH' then 'de' then 'en'.
  const lang = i18n[self.locale] || i18n[self.baseLocale] || i18n['en'];
  // Try finding string by id in the specified language, if missing try English, otherwise use the id itself
  // as the last resort.
  return lang[id] || i18n['en'][id] || id;
}

firebase.initializeApp(FIREBASE_INIT);
const fbMessaging = firebase.messaging();

// This method shows the push notifications while the window is in background.
fbMessaging.onBackgroundMessage(payload => {
  // Notify webapp that a message was received.
  if (webAppChannel) {
    webAppChannel.postMessage(payload.data);
  }

  if (payload.data.silent == 'true') {
    // No need to show anything.
    return;
  }

  const titles = { 'msg': 'new_message', 'sub': 'new_chat' };
  const pushType = payload.data.what || 'msg';
  const title = payload.data.title || self.i18nMessage(titles[pushType]);
  if (title) {
    const options = {
      body: payload.data.content || '', // TODO: content for 'sub' should be topic's or user's title.
      icon: '/img/logo96.png', // TODO: use topic's or user's avatar (would have to fetch for 'sub', read from db for 'msg').
      badge: '/img/badge96.png',
      tag: payload.data.topic || undefined,
      data: {
        topic: payload.data.topic,
        to: payload.data.to
      }
    };
    return self.registration.showNotification(title, options);
  }
});

// Update service worker immediately for both the current client
// and all other active clients.
self.addEventListener('install', _ => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const obsolete = keys.filter(key => key != APP_CACHE &&
      (key.startsWith('tinode-app-') || key == PACKAGE_VERSION));
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// This code handles a click on notification: takes
// the user to the browser tab with the chat or opens a new tab.
self.addEventListener('notificationclick', event => {
  const data = event.notification.data;
  event.notification.close();
  if (!data) {
    console.info("Missing 'data' in notification", event.notification);
    return;
  }

  // The same topic can be visible in several accounts. Ask which tab owns push.
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({type: 'window'});
    const owners = await Promise.all(tabs.map(tab => new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = owns => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(owns ? tab : null);
      };
      const timer = setTimeout(() => finish(false), 500);
      channel.port1.onmessage = reply => finish(reply.data === true);
      tab.postMessage({type: 'owns-push', to: data.to}, [channel.port2]);
    })));
    const owner = owners.find(Boolean);
    if (!owner) {
      // No matching session. Let the user select an account.
      return self.clients.openWindow(self.location.origin);
    }
    await owner.focus();
    owner.postMessage({type: 'open-push', to: data.to, topic: data.topic});
  })());
});

// This is needed for 'Add to Home Screen'.
self.addEventListener('fetch', event => {
  if (event.request.method != 'GET') {
    return;
  }

  // Authenticated attachments must never come from the shared app shell cache.
  const reqUrl = new URL(event.request.url);
  if (reqUrl.searchParams.has('auth') || reqUrl.searchParams.has('secret') ||
      event.request.headers.has('Authorization') || reqUrl.pathname.startsWith('/v0/')) {
    return;
  }

  // Bypass caching for the service worker file itself to prevent update loops.
  if (event.request.url.includes('service-worker.js')) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);

    // Cache handling strategy: for navigation requests (index.html, index-dev.html)
    // use network-first strategy, for all other requests use cache-first strategy.

    if (event.request.mode == 'navigate') {
      // Network-First Strategy
      return fetchAndCache(event.request, cache, reqUrl)
        .catch(() => getFromCache(event.request, cache))
        .catch(() => new Response('Offline text fallback', { status: 503 }));
    } else {
      // Cache-First Strategy
      return getFromCache(event.request, cache)
        .catch(() => fetchAndCache(event.request, cache, reqUrl))
        .catch(() => new Response('', { status: 404 }));
    }
  })());
});

/**
 * Read from cache. Throw an error if item is missing (cache miss).
 */
async function getFromCache(request, cache) {
  const match = await cache.match(request);
  if (!match) {
    throw new Error('Cache miss'); // Rejects the promise to trigger the .catch() block
  }
  return match;
}

/**
 * Fetch from network and silently save copy to a specific cache bucket.
 */
async function fetchAndCache(request, cache, reqUrl) {
  const response = await fetch(request);
  if (!response || response.status != 200 || response.type != 'basic') {
    return response;
  }

  if (reqUrl && (reqUrl.protocol == 'http:' || reqUrl.protocol == 'https:')) {
    await cache.put(request, response.clone());
  }
  return response;
}

// This code gets the human language from the webapp.
self.addEventListener('message', event => {
  const data = (typeof event.data == 'string') ?
    JSON.parse(event.data) : event.data;

  if (data.type == 'clear-caches') {
    event.waitUntil(
      caches.keys().then(keys => Promise.all(keys.map(key => caches.delete(key))))
    );
  } else if (data.type == 'config') {
    // The locale is used for selecting strings in an appropriate language.
    self.locale = data.locale || '';
    self.baseLocale = self.locale.toLowerCase().split(/[-_]/)[0];
  }
});
