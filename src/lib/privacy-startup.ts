/** Apply the saved presentation mask before streamed dashboard content can paint. */
export const privacyStartupScript = `
try {
  const root = document.documentElement;
  const privacy = localStorage.getItem("privacy-mode") === "1" && localStorage.getItem("privacy-keep-off") !== "1";
  const hide = localStorage.getItem("hide-amounts") === "1";
  if (privacy) root.classList.add("privacy");
  if (privacy || hide) root.setAttribute("data-privacy-starting", "");
} catch {
  // Browsers that block storage have no saved display preferences to apply.
}
`;
