function getBaseUrl(): URL {
  const base = import.meta.env.BASE_URL;
  const url = new URL(base, window.location.href);

  if (base === './') {
    const path = window.location.pathname;
    if (path.endsWith('/index.html')) {
      url.pathname = path.slice(0, -'index.html'.length);
    } else if (!path.endsWith('/')) {
      url.pathname = `${path}/`;
    }
  }
  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }
  return url;
}

/** Register the production service worker relative to the deployed base path. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }

  const register = (): void => {
    const baseUrl = getBaseUrl();
    const workerUrl = new URL('sw.js', baseUrl);

    navigator.serviceWorker.register(workerUrl.href, { scope: baseUrl.pathname }).catch((cause) => {
      console.warn('Service worker registration failed.', cause);
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
