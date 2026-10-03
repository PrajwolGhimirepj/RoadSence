// Checks browser-selected image type and size, then reads accepted files as uploadable data URLs.
// Validate a selected browser image and resolve its contents as a data URL.
export function readImage(file) {
  return new Promise(/* Validate the file and resolve or reject when FileReader finishes. */ (resolve, reject) => {
    if (
      !file ||
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      reject(new Error("Choose a JPEG, PNG or WebP image up to 5 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = /* Resolve the completed image data URL. */ () => resolve(reader.result);
    reader.onerror = /* Reject the failed file read with a user-facing message. */ () => reject(new Error("Unable to read this image."));
    reader.readAsDataURL(file);
  });
}
