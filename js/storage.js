// js/storage.js
const PREFIX = 'pc2027_';

export const storage = {
  /**
   * Sauvegarde une donnée avec une durée de vie (TTL en minutes)
   */
  setCache(key, data, ttlMinutes = 30) {
    const record = {
      data,
      expiry: Date.now() + ttlMinutes * 60 * 1000,
    };
    try {
      localStorage.setItem(`${PREFIX}cache_${key}`, JSON.stringify(record));
    } catch (e) {
      console.warn('localStorage plein ou indisponible :', e);
    }
  },

  /**
   * Récupère une donnée en cache si elle n'est pas expirée
   */
  getCache(key) {
    const raw = localStorage.getItem(`${PREFIX}cache_${key}`);
    if (!raw) return null;

    try {
      const record = JSON.parse(raw);
      if (Date.now() > record.expiry) {
        localStorage.removeItem(`${PREFIX}cache_${key}`);
        return null;
      }
      return record.data;
    } catch {
      return null;
    }
  },

  /**
   * Vide uniquement les clés de cache (garde les favoris)
   */
  clearCache() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}cache_`))
      .forEach((k) => localStorage.removeItem(k));
  },

  /**
   * Gestion des contenus sauvegardés ("À lire / écouter plus tard")
   */
  getBookmarks() {
    try {
      return JSON.parse(localStorage.getItem(`${PREFIX}bookmarks`)) || [];
    } catch {
      return [];
    }
  },

  toggleBookmark(item) {
    const bookmarks = this.getBookmarks();
    const index = bookmarks.findIndex((b) => b.id === item.id);

    if (index > -1) {
      bookmarks.splice(index, 1);
    } else {
      bookmarks.unshift(item);
    }

    localStorage.setItem(`${PREFIX}bookmarks`, JSON.stringify(bookmarks));
    return index === -1; // true si ajouté, false si retiré
  },

  isBookmarked(id) {
    return this.getBookmarks().some((b) => b.id === id);
  }
};
