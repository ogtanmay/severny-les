window.addEventListener("error", function () {
  var a = document.getElementById("load");
  if (a && !a.hidden) {
    a.textContent = "Failed to start 3D. Open this page in Chrome with WebGL 2 hardware acceleration enabled.";
  }
});