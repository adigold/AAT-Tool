/* AAT Review loader: about 1 KB on every page. Loads the tool only for logged-in editors or for
   people who opened the review link (the link's key is kept in this browser). */
(function () {
  var C = window.AAT_REVIEW;
  if (!C || window.__aatReviewLoaded) return;
  var KEY = "aat-review.token", stored = null, arrived = false;
  try {
    var u = new URL(location.href), t = u.searchParams.get("aat-review");
    if (t) {
      localStorage.setItem(KEY, t);
      arrived = true;
      u.searchParams.delete("aat-review");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    }
    stored = localStorage.getItem(KEY);
  } catch (e) {}
  if (!C.team && !stored) return;
  window.__aatReviewLoaded = true;
  window.__aatReviewArrived = arrived;
  var s = document.createElement("script");
  s.src = C.app;
  s.async = true;
  document.head.appendChild(s);
})();
