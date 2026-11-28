# Portfolio Admin

A standalone React app for managing the portfolio's Google Sheets data. It uses
the same spreadsheet ID as the portfolio app, and writes changes directly to
that spreadsheet using the Google Sheets API.

## Setup

1. In Google Cloud Console, enable the Google Sheets API and Google Drive API,
   then configure an OAuth 2.0 **Web application** client. Add the admin app's
   local and deployed URLs as authorized JavaScript origins. Add your Google
   account as a test user if the OAuth consent screen is in testing mode.
2. Copy `.env.example` to `.env.local` and set:

   ```env
   REACT_APP_GOOGLE_SHEET_ID=your_spreadsheet_id
   REACT_APP_GOOGLE_CLIENT_ID=your_oauth_web_client_id
   ```

   Use the same spreadsheet ID as `portfolio/.env.local`. These variables are
   public client-side configuration, not secrets. Never put a Google API key
   with write permissions or a client secret in this app.
3. Sign in with a Google account that has edit access to the spreadsheet. The
   app reads worksheet names and column headers from the spreadsheet, so its
   existing worksheets can be managed without duplicating their schema.

## Run

```sh
npm install
npm start
```

The admin app supports adding, editing, searching, and deleting worksheet rows.
For a worksheet with an `ImageURLs` column, the row editor also lets you upload
one or more image files to Google Drive. Each upload is set to **Anyone with the
link can view** so the public portfolio can display it, and its image URL is
appended to the field automatically. Do not upload private images.

Changes are written immediately to Google Sheets. The portfolio continues to
read the same publicly accessible data through OpenSheet; its display can take
a short time to reflect a spreadsheet edit.

The Google sign-in token is held in memory only. Access is authorized by Google
for the signed-in account and is discarded when signing out or reloading the
app. The requested Drive permission is limited to files created by this app.
