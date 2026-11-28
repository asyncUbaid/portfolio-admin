import {
  addWorksheetRow,
  deleteWorksheetRow,
  getWorksheetRows,
  updateWorksheetRow
} from "./googleSheets";

process.env.REACT_APP_GOOGLE_SHEET_ID = "test-sheet";

describe("Google Sheets data operations", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({})
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("maps worksheet values to rows with their actual sheet row numbers", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        values: [
          ["Project", "Visible"],
          ["Portfolio", "TRUE"],
          [],
          ["Dashboard", "FALSE"]
        ]
      })
    });

    await expect(getWorksheetRows("token", "Projects")).resolves.toEqual({
      headers: ["Project", "Visible"],
      rows: [
        { rowNumber: 2, values: ["Portfolio", "TRUE"] },
        { rowNumber: 4, values: ["Dashboard", "FALSE"] }
      ]
    });
  });

  it("appends and updates worksheet values using the Sheets API", async () => {
    await addWorksheetRow("token", "Projects", ["New project", "TRUE"]);
    await updateWorksheetRow("token", "Projects", 3, ["Updated", "FALSE"]);

    const [appendUrl, appendOptions] = global.fetch.mock.calls[0];
    expect(appendUrl).toContain(":append?");
    expect(appendOptions).toMatchObject({
      method: "POST",
      body: JSON.stringify({ values: [["New project", "TRUE"]] })
    });

    const [updateUrl, updateOptions] = global.fetch.mock.calls[1];
    expect(updateUrl).toContain("A3%3AB3");
    expect(updateOptions).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ values: [["Updated", "FALSE"]] })
    });
  });

  it("deletes only the selected worksheet row", async () => {
    await deleteWorksheetRow("token", 17, 5);

    const [, options] = global.fetch.mock.calls[0];
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: 17,
              dimension: "ROWS",
              startIndex: 4,
              endIndex: 5
            }
          }
        }
      ]
    });
  });
});
