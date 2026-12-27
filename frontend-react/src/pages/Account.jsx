import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getUser } from "../services/api";

const EMPTY = { name: "", phone: "", location: "", bio: "", current_password: "", new_password: "" };

function Account() {
  const [form, setForm] = useState(EMPTY);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const user = getUser();

  useEffect(() => {
    api("/account")
      .then(({ account }) => {
        setEmail(account.email);
        setForm({
          ...EMPTY,
          name: account.name,
          phone: account.phone || "",
          location: account.location || "",
          bio: account.bio || "",
        });
      })
      .catch((err) => setMessage(err.message));
  }, []);

  const field = (key, text, type = "text") => (
    <label>
      {text}
      <input className="k-input" type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  const save = async (e) => {
    e.preventDefault();
    try {
      const result = await api("/account", form);
      localStorage.setItem("user", JSON.stringify({ ...user, name: form.name.trim() }));
      setForm({ ...form, current_password: "", new_password: "" });
      setMessage(result.message);
    } catch (err) {
      setMessage(err.message);
    }
  };

  return (
    <div className="k-page">
      <h1>My Profile</h1>
      <p className="k-muted">{email}</p>
      {user.role === "seller" && <p><Link to={`/seller/${user.user_id}`}>View my public shop →</Link></p>}

      <form className="k-form" onSubmit={save} style={{ marginTop: 18 }}>
        {field("name", "Name")}
        {field("phone", "Phone")}
        {field("location", "City / area")}
        <label>
          About you
          <textarea className="k-input" rows="3" maxLength="500" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </label>
        <h2>Change password (optional)</h2>
        {field("current_password", "Current password", "password")}
        {field("new_password", "New password", "password")}
        <button className="k-btn">Save</button>
        {message && <p role="status">{message}</p>}
      </form>
    </div>
  );
}

export default Account;
