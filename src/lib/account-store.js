// Remember credentials per server and user. Only the active account key is tab-local.
const PUSH_OWNER = 'tinode:push-owner';
const ACTIVE = 'tinode:active';
const PREFIX = 'tinode:login:';

export default class AccountStore {
  constructor(server, secure) {
    this.prefix = PREFIX + JSON.stringify([server, !!secure]) + ':';
  }

  get active() {
    const key = sessionStorage.getItem(ACTIVE);
    return key && key.startsWith(this.prefix) ? key.slice(this.prefix.length) : null;
  }

  get(uid) {
    if (!uid) {
      return null;
    }
    let record;
    try {
      record = JSON.parse(localStorage.getItem(this.prefix + uid));
    } catch (_) {
      // A damaged entry must not prevent other accounts from signing in.
      return null;
    }
    if (!record || typeof record.token !== 'string' || !record.token || !(Date.parse(record.expires) > Date.now())) {
      return null;
    }
    return record;
  }

  list() {
    const accounts = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(this.prefix)) {
        const uid = key.slice(this.prefix.length);
        const account = this.get(uid);
        if (account) {
          accounts.push({uid, login: account.login || uid});
        }
      }
    }
    return accounts;
  }

  save(uid, token, login) {
    if (!uid || !token) {
      return;
    }
    const key = this.prefix + uid;
    localStorage.setItem(key, JSON.stringify({
      token: token.token,
      expires: token.expires,
      login: login || this.get(uid)?.login
    }));
    sessionStorage.setItem(ACTIVE, key);
  }

  // Firebase issues one device token per service worker registration.
  ownsNotifications(uid) {
    return !!uid && localStorage.getItem(PUSH_OWNER) === this.prefix + uid;
  }

  canNotify(uid) {
    return !localStorage.getItem(PUSH_OWNER) || this.ownsNotifications(uid);
  }

  claimNotifications(uid) {
    if (!uid || !this.canNotify(uid)) {
      return false;
    }
    localStorage.setItem(PUSH_OWNER, this.prefix + uid);
    return true;
  }

  releaseNotifications(uid) {
    if (!this.ownsNotifications(uid)) {
      return false;
    }
    localStorage.removeItem(PUSH_OWNER);
    return true;
  }

  deselect() {
    sessionStorage.removeItem(ACTIVE);
  }

  forget(uid) {
    if (uid) {
      localStorage.removeItem(this.prefix + uid);
    }
    if (uid === this.active) {
      this.deselect();
    }
  }
}
