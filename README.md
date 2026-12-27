# KLOSET - how to run

**Back up first.** Export your `kloset_db` database and copy your project folder.
Then copy these files over your Closet folder. Keep your own `uploads` folder.

## 1. Database
Start MySQL. If `kloset_db` does not exist yet, run `database/create_database.sql`.
The Go server creates missing tables and columns itself.

## 2. Backend
    cd go-backend
    copy .env.example .env        (Mac/Linux: cp .env.example .env)
Edit `.env`: database password, admin email, admin password, session secret.

    go run .

## 3. Frontend
    cd frontend-react
    npm install
    npm run dev
Open http://localhost:5173 and sign in with the admin email from `.env`
to reach the admin dashboard.

## Who can do what
- **Buyer:** search and filter, likes, cart, buy now, cash on delivery or eSewa,
  cancel unsent orders, confirm delivery, review sellers, chat, report listings, profile.
- **Seller:** list/edit/delete items, sales page (mark shipped/delivered), earnings,
  public shop with reviews, chat, KLOSET Plus and boost, profile.
- **Admin:** overview figures, suspend/reactivate buyers and sellers, remove/restore
  listings, view and cancel orders, track refunds, handle reports.

## Before going live
- KLOSET Plus activates without taking payment.
- eSewa is in test mode. Real refunds are sent by you, then marked in the dashboard.
- Addresses in `frontend-react/src/services/config.js` point to localhost.
