# Google login: design

Date: 2026-12-26
Status: approved (option A)

## Why

Let people use the app without creating a password. Requested by Anderson.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| A. `chrome.identity.launchWebAuthFlow` in the extension | One redirect address to add in Google Cloud | **Picked by Anderson** |
| B. `chrome.identity.getAuthToken` | Separate Google client; may not work in other browsers | Rejected |
| C. Firebase's offscreen page | Most code, plus a page to host | Rejected |

## Design

- **Website:** a "Continue with Google" button on login and register, using Firebase's `signInWithPopup`.
  A new user's profile takes the Google name. Closing the popup shows no error.
- **Extension:** the same button in the popup. Opening Google's window closes the popup, so the
  background worker runs the whole flow: it asks Google for an ID token, checks `state`, and signs in to
  Firebase with the token and a one-time nonce.
- The extension's button is hidden until `VITE_GOOGLE_CLIENT_ID` is set.
- New extension permission: `identity`. It causes no warning for users.
- No change to data or Firestore rules. Sign-ins stay separate.

## To verify

Someone who registered with a password and later uses Google with the same email must keep their tasks.
On the emulator they keep the account and tasks, and Google replaces the password. Still to check with a
throwaway account on the real project.

## Setup for Anderson

Turn on Google in Firebase, add the extension's redirect address to the web client, and add the client ID
as a GitHub variable. Steps go in `docs/deploy-setup.md`.
