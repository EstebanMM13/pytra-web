// Runs before every spec file (angular.json → test → setupFiles). Each test starts with an empty
// localStorage: a spec that saves preferences (rating scale or precision, theme…) must not leak them
// into the specs that run next in the same worker, which depends on the order and made CI flaky.
beforeEach(() => localStorage.clear());
