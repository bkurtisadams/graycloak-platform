# Gamma World v0.6.55 — Email and password sign-in

## Sign in
- Sign in now opens a panel at once: email and password first, Google second, as on GCC.
- It uses the same accounts as Graycloak's Campaign Corner (the same Firebase project), so a GCC email and password work here.
- Create an account (with the name other players will see), and Forgot password? (sends Firebase's reset email).
- Errors are given in plain words, as GCC gives them.

## Fixed
- Clicking Sign in showed "Firebase: Error (auth/cancelled-popup-request)". The first click had to download Firebase before the Google window could open; nothing showed meanwhile, so a second click asked for a second window, which cancels the first. The panel now opens straight away, the Google button stays disabled until Firebase has loaded, and a click while a window is already open is ignored. Closing the Google window yourself no longer shows an error.
