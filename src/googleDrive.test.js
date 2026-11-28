import { uploadImageToDrive } from "./googleDrive";

describe("Google Drive image uploads", () => {
  const file = {
    name: "project.png",
    type: "image/png",
    size: 128
  };

  beforeEach(() => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => "https://upload.example/session" }
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "drive-file-id" })
      })
      .mockResolvedValueOnce({ ok: true });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("uploads the image, enables public link viewing, and returns an embeddable URL", async () => {
    await expect(uploadImageToDrive("token", file)).resolves.toBe(
      "https://drive.google.com/thumbnail?id=drive-file-id&sz=w1600"
    );

    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(global.fetch.mock.calls[0][1].method).toBe("POST");
    expect(global.fetch.mock.calls[1][1]).toMatchObject({
      method: "PUT",
      body: file
    });
    expect(JSON.parse(global.fetch.mock.calls[2][1].body)).toEqual({
      role: "reader",
      type: "anyone"
    });
  });

  it("does not start an upload for a non-image file", async () => {
    await expect(
      uploadImageToDrive("token", { ...file, type: "text/plain" })
    ).rejects.toThrow("Choose an image file to upload.");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("reports when Drive cannot make an uploaded file public", async () => {
    global.fetch.mockReset();
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => "https://upload.example/session" }
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "drive-file-id" })
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: { message: "Sharing is restricted." } })
      });

    await expect(uploadImageToDrive("token", file)).rejects.toThrow(
      "The uploaded file remains in your Drive and was not added to the portfolio field."
    );
  });
});
