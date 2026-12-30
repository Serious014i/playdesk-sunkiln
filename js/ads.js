/* Asks the PlayDesk page for an ad break. Always settles, even if nobody answers. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});
  var ANSWER_LIMIT = 16500;
  var STATUSES = ["completed", "skipped", "unavailable"];
  var waiting = new Map();
  var embedded = window.parent !== window;

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.type !== "playdesk:ad-result") return;
    var entry = waiting.get(data.requestId);
    if (!entry) return;
    waiting.delete(data.requestId);
    entry(STATUSES.indexOf(data.status) >= 0 ? data.status : "unavailable");
  });

  /* onLate runs if the page answers after the game has already moved on. */
  function request(placement, reason, onLate) {
    var id = "sunkiln_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
    var settle;
    var settled = false;
    var promise = new Promise(function (resolve) {
      settle = function (status) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(status);
      };
    });
    var timer = 0;
    if (!embedded) {
      settle("unavailable");
      return { promise: promise, cancel: function () {} };
    }
    timer = window.setTimeout(function () {
      settle("unavailable");
    }, ANSWER_LIMIT);
    waiting.set(id, function (status) {
      if (settled) {
        if (onLate) onLate(status);
      } else {
        settle(status);
      }
    });
    try {
      window.parent.postMessage(
        { type: "playdesk:ad-break", requestId: id, placement: placement, reason: reason },
        "*"
      );
    } catch (error) {
      waiting.delete(id);
      settle("unavailable");
    }
    return {
      promise: promise,
      cancel: function () {
        settle("unavailable");
      }
    };
  }

  SK.Ads = { request: request, embedded: embedded };
})();
