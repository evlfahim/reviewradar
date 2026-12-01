import { smokeCheck } from "reviewradar-core";

const status = document.getElementById("status");
if (status) status.textContent = smokeCheck().message;
