# FruitflyStock

FruitflyStock searches Drosophila stock data in Google Sheets. Before starting
the app, configure a Google Cloud project for OAuth, enable the APIs it uses,
and set up Google Picker credentials.

## 1. Create a Google Cloud project and configure OAuth

1. Sign in to the [Google Cloud Console](https://console.cloud.google.com/) with
   the Google account that will own the project.
2. Create a project (or select an existing one) for FruitflyStock. Keep the
   project handy; the app also needs its numeric project number for Picker.
3. Open **Google Auth Platform** and configure the app's branding and audience.
   For a personal Google account, choose **External** and leave the app in
   **Testing** while setting it up. Add every Google account that will test the
   app as a test user. For a Google Workspace deployment, choose the audience
   appropriate for your organization.
4. In **Data Access**, add the scopes the app requests:
   - `https://www.googleapis.com/auth/drive.file`
   - `https://www.googleapis.com/auth/spreadsheets.readonly`

   Users must grant these scopes when they sign in so the app can show
   spreadsheets in Picker and read their contents.
5. In **Clients**, create an OAuth client ID with application type **Web
   application**. Add the app's origin under **Authorized JavaScript origins**:
   - This Docker app: `https://ffs.ravijey.com`

   Use the origin only: no path or trailing slash. This app uses Google's
   popup-based OAuth flow, so configure JavaScript origins rather than adding a
   redirect URI. This build rejects requests using any other hostname,
   including localhost and IP addresses. Save the client ID and client secret
   for the environment setup below. Keep the client secret private.

   Testing mode only allows listed test users. Before opening an external app
   to general users, publish it and complete Google's OAuth verification if
   required for the configured scopes.

## 2. Enable the Google APIs

In the selected Cloud project, open **APIs & Services → Library** and enable:

- **Google Sheets API** — reads the selected spreadsheets.
- **Google Picker API** — displays the spreadsheet picker in the browser.

The app's Sheets requests use the OAuth access token; the API key configured in
the next step is for Picker.

## 3. Configure Google Picker

1. In **APIs & Services → Credentials**, create an **API key**.
2. Restrict the key:
   - Under **Application restrictions**, choose **Websites** and add the
     browser referrer `https://ffs.ravijey.com/*`.
   - Under **API restrictions**, choose **Restrict key** and select **Google
     Picker API**.
3. Find the project's **Project number** on the project dashboard. This number
   is Picker's App ID; it is not the project name or project ID.

The API key is used in the browser, so it is not a secret. The website and API
restrictions are important. Never expose the OAuth client secret.

## 4. Add credentials to the app

From the repository root, copy the example environment file:

```sh
cp .env.example .env
```

Fill in the four Google values in `.env`. `HOST_PORT` is optional and defaults
to `8080`:

```dotenv
GOOGLE_CLIENT_ID=your-web-oauth-client-id
GOOGLE_CLIENT_SECRET=your-web-oauth-client-secret
GOOGLE_API_KEY=your-restricted-picker-api-key
GOOGLE_APP_ID=your-numeric-google-cloud-project-number
HOST_PORT=8080
```

Use the OAuth client ID and secret from step 1, the restricted API key from
step 3, and the numeric project number from the same Cloud project. Do not add
quotes around the values. The root `.env` file is ignored by Git; do not commit
it or share its client secret. It is also excluded from the Docker build
context. `HOST_PORT` controls the host-side port used by the HTTPS reverse
proxy; it does not change the required public origin.

## 5. Start the app

Install and start Docker Desktop. From the repository root, build the image
first:

```sh
docker compose build
```

This creates the local image `fruitflystock:local` without starting a
container. Confirm it is present with `docker image ls fruitflystock`.
When you're ready to run it, use:

```sh
docker compose up
```

To rebuild and replace an already-running container in one step, use:

```sh
docker compose up --build --force-recreate
```

`docker compose build` by itself only creates an image; it does not replace a
container that is already running.

Open [https://ffs.ravijey.com](https://ffs.ravijey.com). DNS and an HTTPS
reverse proxy must route that hostname to the host port set by `HOST_PORT`;
the proxy must preserve the `ffs.ravijey.com` Host header. Docker Compose maps
that host port to port `8080` inside the container and provides the four Google
values to the server as .NET configuration. The Google values are required;
`HOST_PORT` is optional.

`HOST_PORT` only changes the host-side port mapping; the app continues to
listen on port `8080` inside the container. Host filtering only accepts
`ffs.ravijey.com`; direct access through localhost or an IP address is rejected.
Keep the OAuth client secret in the server's environment, not in browser code.

## Publish and run the image from GitHub Container Registry

The GitHub Actions workflow at `.github/workflows/publish-container.yml`
builds and publishes `ghcr.io/ravijeyms/fruitflystockapp:latest` whenever code
is pushed to `main`. Pushing a version tag such as `v1.2.0` also publishes
versioned tags. The Docker build context excludes `.env`, and the workflow
does not pass Google credentials to the build.

After the first successful workflow run, find the package under the
repository's **Packages** page. GitHub Container Registry packages are private
by default unless their visibility is changed. To let a friend pull without
logging in, change the package visibility to public; otherwise, they need to
authenticate to `ghcr.io` with permission to read the package.

Your friend can create their own Compose file in any folder and run the
published image without this repository or its `.env` file:

```yaml
services:
  fruitflystock:
    image: ghcr.io/ravijeyms/fruitflystockapp:latest
    ports:
      - "8090:8080"
    environment:
      ASPNETCORE_ENVIRONMENT: Production
      Google__ClientId: "their-client-id"
      Google__ClientSecret: "their-client-secret"
      Google__ApiKey: "their-picker-api-key"
      Google__AppId: "their-google-project-number"
```

They can start it with `docker compose up -d` from that folder, but this
temporary build only accepts `ffs.ravijey.com`; direct localhost/IP access and
other hostnames are rejected. The left port can be changed; the right side
must remain `8080`. These settings are supplied when the container starts and
are not stored in the image. Keep the Compose file private because it contains
the OAuth client secret.

## 6. Use the app

1. Select **Sign in with Google** in the top bar and approve the requested
   access.
2. After signing in, select **Choose spreadsheets** in the top bar, pick one or
   more spreadsheets, and confirm the selection.
3. Each spreadsheet's first tab must have the stock columns in the expected
   order in columns A:K. Connected spreadsheets are combined for searching.
4. All loaded stocks appear when the search is blank. Enter a search term to
   filter results, or open **Common terms** on the right to add a suggested
   term. Select results with their checkboxes. Open **Label cart** in the
   top-right corner to review or remove labels. Choose **Copies each** and
   select **Download labels** to export template-style PNG sheets. One sheet
   downloads as a PNG image; multiple sheets download together in a ZIP file.
5. To reuse a collection, enter a name under **Save current cart as**. Saved
   lists stay in this browser. Use **Add** to merge a saved list into the
   current cart, or **Delete** to remove a saved list.

## Troubleshooting

- **OAuth origin error:** Make sure `https://ffs.ravijey.com` is listed under
  the OAuth client's **Authorized JavaScript origins** and that the browser is
  using that exact HTTPS origin.
- **Google sign-in unavailable:** Confirm the client ID is set in `.env` and
  the signed-in Google account is listed as a test user if the consent screen
  is in Testing.
- **Picker fails to load:** Confirm that the Google Picker API is enabled, the
  API key's website restriction matches the browser URL, and its API
  restriction includes Google Picker API. Also check that `GOOGLE_APP_ID` is
  the numeric project number.
- **Antiforgery token could not be decrypted / key not found:** The Compose
  setup persists ASP.NET Core Data Protection keys across container recreation.
  After the first deployment with this volume, clear site data for the app's
  origin once so the browser drops cookies protected by the previous key.
- **Buttons do not respond or Blazor reports a startup error:** Rebuild and
  recreate the container with `docker compose up --build --force-recreate`.
  In the browser's Network panel, confirm `/_framework/blazor.web.js` returns
  HTTP 200; a missing script or failed Blazor connection prevents interactive
  buttons from working.
- **Spreadsheets cannot be read:** Confirm that the Google Sheets API is
  enabled and that sign-in was granted the requested scopes.
