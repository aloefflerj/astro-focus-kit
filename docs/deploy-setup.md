# Deploy setup

What to do once so that every push to `main` deploys the app. Until step 4 is done, pushes to `main`
only run the checks.

Everything here fits the free plan. **Don't add a billing account or upgrade to Blaze.**

## 1. Create the Firebase project

In the [Firebase console](https://console.firebase.google.com):

1. Create a project. Its ID becomes part of the address: `https://PROJECT_ID.web.app`. Google
   Analytics isn't needed.
2. **Authentication > Sign-in method**: turn on **Email/Password**.
3. **Firestore Database > Create database**: Standard edition, location `southamerica-east1`
   (São Paulo), production mode. **The location can't be changed later.**
4. **Hosting**: click **Get started** and skip through the instructions.
5. **Project settings > Your apps**: add a **Web** app. Keep the `firebaseConfig` values it shows for
   step 3. They identify the project and aren't secret; the Firestore rules protect the data.

## 2. Let GitHub deploy

GitHub signs in to Google Cloud without a stored key, and only from this repo's `main` branch.

Open [Cloud Shell](https://shell.cloud.google.com), set your project ID in the first line and run:

```bash
PROJECT_ID=your-project-id
REPO=aloefflerj/astro-focus-kit

gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
POOL="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github"
DEPLOYER="github-deploy@$PROJECT_ID.iam.gserviceaccount.com"

gcloud services enable iam.googleapis.com iamcredentials.googleapis.com \
  cloudresourcemanager.googleapis.com sts.googleapis.com

gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc astro-focus-kit \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition="assertion.repository == '$REPO' && assertion.ref == 'refs/heads/main'"

gcloud iam service-accounts create github-deploy
for ROLE in firebasehosting.admin firebaserules.admin serviceusage.apiKeysViewer serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:$DEPLOYER" --role="roles/$ROLE" --condition=None
done
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO"

echo "GCP_WIF_PROVIDER           $POOL/providers/astro-focus-kit"
echo "GCP_DEPLOY_SERVICE_ACCOUNT $DEPLOYER"
```

The last two lines printed are needed in step 3. If a command says the service account doesn't exist, it
was created only seconds ago: run the commands from `for ROLE` to the end again. New permissions can take
about 5 minutes to work.

## 3. Add the values to GitHub

In the repo, open **Settings > Secrets and variables > Actions > Variables** and add these repository
variables:

| Variable | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | the project ID |
| `VITE_FIREBASE_API_KEY` | `apiKey` from `firebaseConfig` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` from `firebaseConfig` |
| `VITE_FIREBASE_APP_ID` | `appId` from `firebaseConfig` |
| `VITE_WEB_BASE_URL` | `https://PROJECT_ID.web.app`, without a slash at the end |
| `GCP_WIF_PROVIDER` | printed in step 2 |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | printed in step 2 |

## 4. Deploy

Push to `main`, or run **Actions > Deploy > Run workflow**. Then open the site and register.

If a deploy fails on a missing permission, add only the role named in the error to `github-deploy`,
and add it to the list in step 2.

If keyless sign-in can't be made to work, create a JSON key for `github-deploy`, save it as the GitHub
**secret** `GCP_SERVICE_ACCOUNT_KEY`, and in `deploy.yml` replace the two inputs of the `web` job's
`google-github-actions/auth` step with `credentials_json: ${{ secrets.GCP_SERVICE_ACCOUNT_KEY }}`. Never commit
the key.

## 5. Publish the extension

The website works without this step. Do it after step 4, because the extension is built with the
site's address.

1. Turn on 2-step verification for the Google account that owns the extension. The Chrome Web Store
   requires it.
2. In Cloud Shell, with the variables from step 2 still set:

   ```bash
   gcloud services enable chromewebstore.googleapis.com
   gcloud iam service-accounts create chrome-web-store
   PUBLISHER="chrome-web-store@$PROJECT_ID.iam.gserviceaccount.com"
   gcloud iam service-accounts add-iam-policy-binding "$PUBLISHER" \
     --role=roles/iam.workloadIdentityUser \
     --member="principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO"
   echo "$PUBLISHER"
   ```

3. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), open **Account** and
   add that service account's email.
4. On the extension's **Privacy** page, explain the permissions and update the data answers:
   - `tabs`: compares the address of open tabs with the user's list of blocked sites.
   - `storage`: keeps a copy of the blocked sites and today's task count.
   - `alarms`: blocks sites again when procrastination time ends.
   - The extension handles the user's email and password (to sign in), and compares web addresses on
     the user's computer. It doesn't send browsing history anywhere.
5. Check the version that is live now. New versions are numbered `1.0.x`, so it must be lower than
   `1.0`. If it isn't, raise `EXTENSION_VERSION` in `deploy.yml`.
6. Add the repository variables:

   | Variable | Value |
   |---|---|
   | `CWS_ITEM_ID` | `eoepehbjoahjnefiddgjgaenfkfbihgm` |
   | `CWS_SERVICE_ACCOUNT` | printed above |
   | `CWS_PUBLISHER_ID` | Developer Dashboard > **Publisher > Settings** |

7. Run **Actions > Deploy > Run workflow**. The first run always submits the extension.

From then on, a push submits a new version if the extension changed since the last one submitted, including
changes whose own run failed. To submit without a change, tick **Publish the extension even if it did not
change** when running the workflow. Google reviews each one before
users get it. If the previous version is still in review, the submission can fail; run the workflow
again once the review is over.

## 6. Google login

The website and the extension need separate steps. If the extension isn't published yet, do this before
step 5, so its first version already has the button.

**Website**

1. Firebase console, **Authentication > Sign-in method > Add new provider > Google**: turn it on and
   choose a support email. Until then, the website's Google button shows an error.
2. In the same place, open **Web SDK configuration** and copy the **Web client ID**. The client secret
   isn't needed anywhere.

**Extension**

3. In [Google Cloud > Credentials](https://console.cloud.google.com/apis/credentials), with the same
   project selected, open the OAuth client that has that ID (usually "Web client (auto created by Google
   Service)"). Under **Authorized redirect URIs**, add this address, including the slash at the end, and
   save:

   ```
   https://eoepehbjoahjnefiddgjgaenfkfbihgm.chromiumapp.org/
   ```

   Keep the addresses that are already there; the website uses them.
4. In **Google Auth Platform > Audience**, check that the publishing status is **In production**. In
   **Testing**, only the test users you list can sign in.
5. Add the GitHub repository variable `VITE_GOOGLE_CLIENT_ID` with the Web client ID. The extension hides
   its Google button until this is set.
6. On the extension's **Privacy** page in the Developer Dashboard, explain `identity`: it opens Google's
   sign-in window.

An extension loaded with **Load unpacked** has a different ID. To try Google login there, also add
`https://THAT_ID.chromiumapp.org/` in step 3.

If someone registered with a password and later uses Google with the same Gmail address, Firebase
replaces the password with Google. They keep their account and tasks, but must use Google from then on.

## 7. Music on YouTube

The extension's popup has a switch that lets only music through on YouTube while it is blocked. It asks
YouTube's own API which videos are music, which is free and needs no billing account: 10,000 requests a
day, for everyone who uses the extension together. The popup hides the switch until this is done.

1. In [Google Cloud > YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com),
   with the same project selected, click **Enable**.
2. In [Credentials](https://console.cloud.google.com/apis/credentials), choose **Create credentials > API
   key**. Name it `YouTube music`, and under **API restrictions** choose **Restrict key > YouTube Data API
   v3**. The key can be read by anyone who has the extension, so it must not work for anything else.
3. Add it as the GitHub repository variable `VITE_YOUTUBE_API_KEY`. It is used from the next version of the
   extension; to publish one without other changes, see the end of step 5.
4. On the extension's **Privacy** page in the Developer Dashboard, explain:
   - `scripting`: puts the script that hides videos that aren't music on YouTube's pages.
   - Access to `www.youtube.com`: optional, and only asked for when the user turns the switch on. Reads
     which videos a page shows, to hide the ones that aren't music. Their IDs are sent only to YouTube.

## 8. Claude connector

Lets Claude add things to Astro ("quero adicionar leite à lista de compras"). It runs on
[Cloudflare Workers' free plan](https://developers.cloudflare.com/workers/platform/pricing/): past 100,000
requests a day it stops until the next day, and never charges. Firebase stays on the Spark plan.

1. Create a [Cloudflare](https://dash.cloudflare.com/sign-up) account and stay on the **Free** plan.
2. Open **Workers & Pages** and choose the account's `workers.dev` subdomain if it asks for one. The
   connector's address will be `https://astro-focus-kit.<subdomain>.workers.dev`.
3. In [API Tokens](https://dash.cloudflare.com/profile/api-tokens), create one with the template **Edit
   Cloudflare Workers**, only for this account. Under zone resources, any choice works: no zone is used.
4. In the GitHub repository, under **Settings > Secrets and variables > Actions**, add:
   - the **secret** `CLOUDFLARE_API_TOKEN`: the token from step 3. Never a variable: those are public.
   - the **variable** `CLOUDFLARE_ACCOUNT_ID`: the account ID shown in **Workers & Pages**.
   - the **variable** `VITE_CONNECTOR_URL`: the address from step 2, without a `/` at the end.
5. Run the **Deploy** workflow. The first run also creates the storage for the sign-ins.
6. In Claude, open **Settings > Connectors**, add a custom connector with the address followed by `/mcp`,
   and click **Connect**. Astro asks for confirmation.

To disconnect Claude, open **Settings > Claude** in Astro. To turn the connector off for everyone, delete the
Worker in Cloudflare and the variable in GitHub.

## 9. Reported pictures

Anyone who visits a planet can report a picture, which hides it from all visitors right away. Nothing tells you
about it, so look now and then in the [Firebase console](https://console.firebase.google.com/), under
**Firestore Database > reports**. Each report says the `planet`, the `picture` and who reported it (`by`).

To see what it was, open `planets/<planet>/pictures/<picture>`: it has the note and the picture's bytes. The
owner's account is in `planets/<planet>/private/owner`.

- **The picture is fine:** delete the report, and visitors see it again.
- **It isn't:** leave the report. Deleting the picture's document as well removes the copy.
- **The whole planet has to go:** change `uid` in `planets/<planet>/private/owner` to `blocked`, then delete
  the `pictures` collection and the planet's document. Don't delete `owner`: someone else could then claim the
  planet. The owner keeps the private planet but can't open it again. If they find a way to come back, disable
  the account under **Authentication**.

When someone asks to delete their account, `users/<uid>/planet/mine` has the id of their planet. Delete that
planet with its `pictures` too.

## 10. Google Calendar

Shows people their calendar in Today and Week. It needs the server from step 8. In the
[Google Cloud console](https://console.cloud.google.com/), choose the same project as Firebase, then:

1. **APIs & Services > Library:** find **Google Calendar API** and enable it. It is free.
2. **Google Auth Platform > Data access > Add or remove scopes:** add these two, and save:
   - `https://www.googleapis.com/auth/calendar.events.readonly`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
3. **Google Auth Platform > Audience:** the user type is **External**, and the publishing status has to be **In
   production**. In "Testing", Google ends every connection after 7 days.
4. **Google Auth Platform > Clients > Create client:** type **Web application**, name `Astro calendar`. Under
   **Authorized redirect URIs**, add the address of the web app followed by `/connect-calendar`, for example
   `https://astro-focus-kit.web.app/connect-calendar`.
5. In the GitHub repository, under **Settings > Secrets and variables > Actions**, add:
   - the **variable** `GOOGLE_CALENDAR_CLIENT_ID`: the client ID.
   - the **secret** `GOOGLE_CALENDAR_CLIENT_SECRET`: the client secret. Google shows it only once.
6. Run the **Deploy** workflow. Then, in Astro, open **Settings > Google Calendar**.

Google warns that it hasn't verified the app: **Advanced > Go to ...** continues. Without its review, at most 100
people can ever connect a calendar. Signing in to Astro with Google isn't affected.

A new client secret disconnects everyone's calendar, because the stored access is encrypted with it.

To try it on your computer, run `npm run google -w @afk/connector` (it stands in for Google) next to the emulators,
the web app and `npm run dev -w @afk/connector`.

## 11. Notifications

Reminders on phones and computers. They need the server from step 8, and a key that says they come from Astro.

1. Run this once, in the repository. It makes the key and saves it in GitHub as the **secret** `PUSH_PRIVATE_KEY`,
   without showing it:

   ```bash
   node connector/dev/makePushKey.mjs | gh secret set PUSH_PRIVATE_KEY
   ```

2. Run the **Deploy** workflow.
3. In Astro, open **Settings > Notifications** on each device. On an iPhone, add Astro to the Home Screen first and
   open it from there.

Keep the same key: with a new one, everyone has to turn their reminders on again.
