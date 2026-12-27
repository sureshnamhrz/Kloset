import { API_URL } from "./config";

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    localStorage.removeItem("user");
    return null;
  }
}

// Calls the Go API with the session cookie. Pass an object to send it as JSON.
// Throws an Error carrying the server's message when the request fails.
export async function api(path, body) {
  const options = { credentials: "include" };
  if (body) {
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  let data;
  try {
    const response = await fetch(`${API_URL}${path}`, options);
    data = await response.json();
  } catch {
    throw new Error("Unable to connect to the server.");
  }
  if (!data.success) {
    throw new Error(data.message || "Something went wrong.");
  }
  return data;
}

export const money = (value) => `NPR ${Number(value || 0).toLocaleString("en-IN")}`;

export const day = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export const label = (value) => String(value || "").replaceAll("_", " ");
