import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addWorksheetRow,
  deleteWorksheetRow,
  getWorksheetRows,
  getWorksheets,
  updateWorksheetRow
} from "./googleSheets";
import { uploadImageToDrive } from "./googleDrive";

const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID?.trim();

function App() {
  const [token, setToken] = useState("");
  const [worksheets, setWorksheets] = useState([]);
  const [selectedSheetId, setSelectedSheetId] = useState("");
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(null);
  const [search, setSearch] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  const selectedSheet = worksheets.find(
    (sheet) => String(sheet.sheetId) === selectedSheetId
  );

  const loadData = useCallback(async (accessToken, sheetId) => {
    if (!accessToken) return;

    setLoading(true);
    setError("");

    try {
      const availableSheets = await getWorksheets(accessToken);
      setWorksheets(availableSheets);
      const nextSheetId =
        availableSheets.find((sheet) => String(sheet.sheetId) === sheetId)?.sheetId ??
        availableSheets[0]?.sheetId;

      if (nextSheetId === undefined) {
        setSelectedSheetId("");
        setHeaders([]);
        setRows([]);
        return true;
      }

      const sheet = availableSheets.find(
        (item) => String(item.sheetId) === String(nextSheetId)
      );
      setSelectedSheetId(String(nextSheetId));
      const data = await getWorksheetRows(accessToken, sheet.title);
      setHeaders(data.headers);
      setRows(data.rows);
      return true;
    } catch (loadError) {
      setError(loadError.message || "Could not load spreadsheet data.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) loadData(token, "");
  }, [token, loadData]);

  const signIn = () => {
    setError("");

    if (!clientId) {
      setError("Set REACT_APP_GOOGLE_CLIENT_ID in portfolio-admin/.env.local.");
      return;
    }

    if (!window.google?.accounts?.oauth2) {
      setError("Google sign-in is still loading. Please try again in a moment.");
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive.file"
      ].join(" "),
      callback: (response) => {
        if (response.error) {
          setError(response.error_description || response.error);
          return;
        }
        setToken(response.access_token);
      },
      error_callback: (response) => {
        setError(response.message || "Google sign-in could not be completed.");
      }
    });

    tokenClient.requestAccessToken({ prompt: "consent" });
  };

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(({ values }) =>
      values.some((value) => String(value).toLowerCase().includes(query))
    );
  }, [rows, search]);

  const openEditor = (row) => {
    setEditor({
      rowNumber: row?.rowNumber,
      values: row ? [...row.values] : headers.map(() => "")
    });
    setError("");
    setNotice("");
    setUploadStatus("");
  };

  const uploadImages = async (files, fieldIndex) => {
    const imageFiles = Array.from(files);
    if (!imageFiles.length) return;

    setUploadingImage(true);
    setError("");
    setNotice("");

    try {
      for (const file of imageFiles) {
        const url = await uploadImageToDrive(token, file, setUploadStatus);
        setEditor((current) => {
          if (!current) return current;
          const currentUrls = String(current.values[fieldIndex] ?? "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);

          return {
            ...current,
            values: current.values.map((value, index) =>
              index === fieldIndex ? [...currentUrls, url].join(", ") : value
            )
          };
        });
      }

      setUploadStatus(
        `${imageFiles.length} image${imageFiles.length === 1 ? "" : "s"} added to the field.`
      );
    } catch (uploadError) {
      setError(uploadError.message || "Could not upload the image.");
    } finally {
      setUploadingImage(false);
    }
  };

  const saveRow = async (event) => {
    event.preventDefault();
    if (!selectedSheet || !editor || uploadingImage) return;
    setSaving(true);
    setError("");
    setNotice("");
    setUploadStatus("");

    try {
      if (editor.rowNumber) {
        await updateWorksheetRow(
          token,
          selectedSheet.title,
          editor.rowNumber,
          editor.values
        );
      } else {
        await addWorksheetRow(token, selectedSheet.title, editor.values);
      }
      setEditor(null);
      const refreshed = await loadData(token, selectedSheetId);
      if (refreshed) {
        setNotice(
          editor.rowNumber
            ? "Changes saved to Google Sheets."
            : "New row added to Google Sheets."
        );
      }
    } catch (saveError) {
      setError(saveError.message || "Could not save this row.");
    } finally {
      setSaving(false);
    }
  };

  const removeRow = async (row) => {
    if (!selectedSheet) return;
    const confirmed = window.confirm(
      `Delete row ${row.rowNumber} from "${selectedSheet.title}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setSaving(true);
    setError("");
    setUploadStatus("");
    setNotice("");
    try {
      await deleteWorksheetRow(token, selectedSheet.sheetId, row.rowNumber);
      if (await loadData(token, selectedSheetId)) {
        setNotice("Row deleted from Google Sheets.");
      }
    } catch (deleteError) {
      setError(deleteError.message || "Could not delete this row.");
    } finally {
      setSaving(false);
    }
  };

  const changeSheet = (event) => {
    const sheetId = event.target.value;
    setSelectedSheetId(sheetId);
    setSearch("");
    setHeaders([]);
    setRows([]);
    setNotice("");
    loadData(token, sheetId);
  };

  const signOut = () => {
    if (token && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(token, () => {});
    }
    setToken("");
    setWorksheets([]);
    setSelectedSheetId("");
    setHeaders([]);
    setRows([]);
    setNotice("");
    setError("");
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Portfolio admin home">
          <span className="brand-mark">P</span>
          <span>portfolio<span className="brand-light">/admin</span></span>
        </a>
        <div className="connection-area">
          {token ? (
            <>
              <span className="connection-status"><span /> Google connected</span>
              <button className="button button-quiet" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <span className="connection-status connection-muted">Not connected</span>
          )}
        </div>
      </header>

      <section className="page-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">YOUR CONTENT, IN ONE PLACE</p>
            <h1>Portfolio dashboard</h1>
            <p className="heading-copy">
              Manage the information that powers your portfolio website.
            </p>
          </div>
          {token && selectedSheet && (
            <button className="button button-primary" onClick={() => openEditor()}>
              <span aria-hidden="true">＋</span> Add row
            </button>
          )}
        </div>

        {!token ? (
          <section className="welcome-card">
            <div className="welcome-icon" aria-hidden="true">↗</div>
            <h2>Connect your portfolio spreadsheet</h2>
            <p>
              Sign in with a Google account that has edit access. Your account
              permissions protect every change; no spreadsheet password is stored here.
            </p>
            <button className="button button-primary button-large" onClick={signIn}>
              <GoogleIcon /> Continue with Google
            </button>
            <span className="secure-note"><span aria-hidden="true">⌑</span> Secure sign-in with Google</span>
          </section>
        ) : (
          <>
            <section className="toolbar">
              <label className="select-wrap">
                <span>WORKSHEET</span>
                <select
                  aria-label="Select worksheet"
                  value={selectedSheetId}
                  onChange={changeSheet}
                  disabled={loading || worksheets.length === 0}
                >
                  {worksheets.map((sheet) => (
                    <option key={sheet.sheetId} value={sheet.sheetId}>{sheet.title}</option>
                  ))}
                </select>
              </label>
              <label className="search-wrap">
                <span className="search-icon" aria-hidden="true">⌕</span>
                <input
                  aria-label="Search rows"
                  type="search"
                  placeholder="Search rows..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <button
                className="button button-quiet refresh-button"
                onClick={() => {
                  setNotice("");
                  loadData(token, selectedSheetId);
                }}
                disabled={loading || saving}
              >
                <span aria-hidden="true">↻</span> Refresh
              </button>
            </section>

            {error && <div className="feedback feedback-error" role="alert">{error}</div>}
            {notice && <div className="feedback feedback-success" role="status">{notice}</div>}

            <section className="table-card" aria-label={`${selectedSheet?.title || "Worksheet"} data`}>
              <div className="table-heading">
                <div>
                  <h2>{selectedSheet?.title || "Worksheets"}</h2>
                  <p>{loading ? "Loading rows…" : `${filteredRows.length} ${filteredRows.length === 1 ? "row" : "rows"}`}</p>
                </div>
                {saving && <span className="saving-indicator">Saving…</span>}
              </div>
              {loading ? (
                <div className="empty-state"><span className="spinner" /> Loading spreadsheet data</div>
              ) : headers.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">▤</span>
                  <strong>No column headers found</strong>
                  <span>Add column names in the first row of this worksheet, then refresh.</span>
                </div>
              ) : rows.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">▤</span>
                  <strong>This worksheet is empty</strong>
                  <span>Add your first row to start managing this section.</span>
                  <button className="button button-primary" onClick={() => openEditor()}>Add first row</button>
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="empty-state">No rows match “{search}”.</div>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {headers.map((header, index) => (
                          <th key={`${header}-${index}`}>{header || `Column ${index + 1}`}</th>
                        ))}
                        <th className="actions-heading">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map((row) => (
                        <tr key={row.rowNumber}>
                          {row.values.map((value, index) => (
                            <td key={`${row.rowNumber}-${index}`}>
                              {String(value).length > 150
                                ? `${String(value).slice(0, 147)}…`
                                : value}
                            </td>
                          ))}
                          <td className="row-actions">
                            <button className="text-button" onClick={() => openEditor(row)}>Edit</button>
                            <button className="text-button text-danger" onClick={() => removeRow(row)}>Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <p className="data-note">
              Changes are written directly to this Google Sheet. Your public portfolio
              reads the same data and may take a short time to refresh.
            </p>
          </>
        )}
      </section>

      {editor && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving && !uploadingImage) {
            setEditor(null);
          }
        }}>
          <section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
            <header className="modal-header">
              <div>
                <p className="eyebrow">{selectedSheet?.title}</p>
                <h2 id="editor-title">{editor.rowNumber ? "Edit row" : "Add a row"}</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                aria-label="Close editor"
                onClick={() => setEditor(null)}
                disabled={saving || uploadingImage}
              >×</button>
            </header>
            <form onSubmit={saveRow}>
              <div className="form-grid">
                {headers.map((header, index) => (
                  <div className="field" key={`${header}-${index}`}>
                    <label htmlFor={`field-${index}`}>{header || `Column ${index + 1}`}</label>
                    {String(editor.values[index] ?? "").length > 90 || /description|about|work|tagline/i.test(header) ? (
                      <textarea
                        id={`field-${index}`}
                        rows={3}
                        value={editor.values[index] ?? ""}
                        onChange={(event) => setEditor((current) => ({
                          ...current,
                          values: current.values.map((value, valueIndex) =>
                            valueIndex === index ? event.target.value : value
                          )
                        }))}
                      />
                    ) : (
                      <input
                        id={`field-${index}`}
                        value={editor.values[index] ?? ""}
                        onChange={(event) => setEditor((current) => ({
                          ...current,
                          values: current.values.map((value, valueIndex) =>
                            valueIndex === index ? event.target.value : value
                          )
                        }))}
                      />
                    )}
                    {/^image\s*urls?$/i.test(header.trim()) && (
                      <div className="image-upload">
                        <label className="button button-quiet upload-button">
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            aria-label="Upload project images"
                            disabled={uploadingImage || saving}
                            onChange={(event) => {
                              uploadImages(event.target.files, index);
                              event.target.value = "";
                            }}
                          />
                          {uploadingImage ? "Uploading…" : "Upload image"}
                        </label>
                        <span className="image-upload-note">
                          Uploaded images are shared by link so your public portfolio can display them.
                        </span>
                        {uploadStatus && (
                          <span className="image-upload-status" role="status">{uploadStatus}</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {error && <div className="feedback feedback-error" role="alert">{error}</div>}
              <footer className="modal-actions">
                <button className="button button-quiet" type="button" onClick={() => setEditor(null)} disabled={saving || uploadingImage}>
                  Cancel
                </button>
                <button className="button button-primary" type="submit" disabled={saving || uploadingImage}>
                  {saving ? "Saving…" : uploadingImage ? "Uploading…" : editor.rowNumber ? "Save changes" : "Add row"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg className="google-icon" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" transform="translate(0 5)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.59 5.89c4.42-4.08 7.18-10.08 7.18-17.54z" transform="translate(0 -5)" />
      <path fill="#FBBC05" d="M10.53 28.41a14.4 14.4 0 0 1 0-8.82l-7.98-6.19a23.9 23.9 0 0 0 0 21.2l7.98-6.19z" transform="translate(0 5)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.59-5.89c-2.11 1.41-4.81 2.25-8.31 2.25-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" transform="translate(0 -5)" />
    </svg>
  );
}

export default App;
