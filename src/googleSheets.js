const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

const getSheetId = () => {
  const sheetId = process.env.REACT_APP_GOOGLE_SHEET_ID?.trim();
  if (!sheetId) {
    throw new Error(
      "Set REACT_APP_GOOGLE_SHEET_ID in portfolio-admin/.env.local, then restart the admin app."
    );
  }
  return sheetId;
};

const getRange = (title, range = "A:ZZ") =>
  `'${title.replace(/'/g, "''")}'!${range}`;

const request = async (token, url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const message = result.error?.message || `Google Sheets returned HTTP ${response.status}.`;
    if (response.status === 401) {
      throw new Error(`${message} Your Google access has expired; sign in again.`);
    }
    if (response.status === 403) {
      throw new Error(
        `${message} Confirm that Sheets API is enabled and this Google account can edit the spreadsheet.`
      );
    }
    throw new Error(message);
  }

  return response.status === 204 ? null : response.json();
};

const getBaseUrl = () => `${SHEETS_API}/${encodeURIComponent(getSheetId())}`;

export const getWorksheets = async (token) => {
  const query = new URLSearchParams({
    fields: "sheets.properties(sheetId,title)"
  });
  const data = await request(token, `${getBaseUrl()}?${query}`);
  return (data.sheets || []).map(({ properties }) => properties);
};

export const getWorksheetRows = async (token, title) => {
  const range = encodeURIComponent(getRange(title));
  const data = await request(token, `${getBaseUrl()}/values/${range}`);
  const [headers = [], ...rows] = data.values || [];
  return {
    headers,
    rows: rows
      .map((values, index) => ({
        rowNumber: index + 2,
        values: headers.map((_, columnIndex) => values[columnIndex] ?? "")
      }))
      .filter(({ values }) => values.some((value) => String(value).trim()))
  };
};

export const addWorksheetRow = async (token, title, values) => {
  const range = encodeURIComponent(getRange(title));
  const query = new URLSearchParams({
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS"
  });
  await request(token, `${getBaseUrl()}/values/${range}:append?${query}`, {
    method: "POST",
    body: JSON.stringify({ values: [values] })
  });
};

export const updateWorksheetRow = async (token, title, rowNumber, values) => {
  const endColumn = getColumnName(values.length);
  const range = encodeURIComponent(
    getRange(title, `A${rowNumber}:${endColumn}${rowNumber}`)
  );
  const query = new URLSearchParams({ valueInputOption: "USER_ENTERED" });
  await request(token, `${getBaseUrl()}/values/${range}?${query}`, {
    method: "PUT",
    body: JSON.stringify({ values: [values] })
  });
};

export const deleteWorksheetRow = async (token, sheetId, rowNumber) => {
  await request(token, `${getBaseUrl()}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: rowNumber - 1,
              endIndex: rowNumber
            }
          }
        }
      ]
    })
  });
};

const getColumnName = (columnNumber) => {
  let name = "";
  let number = columnNumber;

  while (number > 0) {
    const remainder = (number - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    number = Math.floor((number - 1) / 26);
  }

  return name;
};
