const DRIVE_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";

const getErrorMessage = async (response) => {
  const result = await response.json().catch(() => ({}));
  return result.error?.message || `Google Drive returned HTTP ${response.status}.`;
};

const ensureSuccess = async (response, action) => {
  if (response.ok) return;

  const message = await getErrorMessage(response);
  if (response.status === 401) {
    throw new Error(`${message} Your Google access has expired; sign in again.`);
  }
  if (response.status === 403) {
    throw new Error(
      `${message} Confirm that the Google Drive API is enabled and this account can manage the uploaded file.`
    );
  }
  throw new Error(`${action}: ${message}`);
};

export const uploadImageToDrive = async (token, file, onStatus = () => {}) => {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file to upload.");
  }

  onStatus(`Uploading ${file.name} to Google Drive…`);
  const sessionResponse = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=resumable&fields=id,name`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Upload-Content-Type": file.type,
        "X-Upload-Content-Length": String(file.size)
      },
      body: JSON.stringify({ name: file.name, mimeType: file.type })
    }
  );
  await ensureSuccess(sessionResponse, "Could not start the Drive upload");

  const uploadUrl = sessionResponse.headers.get("Location");
  if (!uploadUrl) {
    throw new Error("Google Drive did not return an upload URL. Please try again.");
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": file.type
    },
    body: file
  });
  await ensureSuccess(uploadResponse, "Could not upload the image");
  const uploadedFile = await uploadResponse.json();

  if (!uploadedFile.id) {
    throw new Error("Google Drive uploaded the image but did not return its file ID.");
  }

  onStatus(`Making ${file.name} viewable on your portfolio…`);
  const permissionResponse = await fetch(
    `${DRIVE_API}/${encodeURIComponent(uploadedFile.id)}/permissions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ role: "reader", type: "anyone" })
    }
  );

  try {
    await ensureSuccess(permissionResponse, "The image was uploaded, but link sharing could not be enabled");
  } catch (error) {
    throw new Error(
      `${error.message} The uploaded file remains in your Drive and was not added to the portfolio field.`
    );
  }

  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(uploadedFile.id)}&sz=w1600`;
};
