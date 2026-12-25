"use strict";

const { openDatabase } = require("../server");

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin:grant -- <registered-account-email>");
  process.exitCode = 1;
} else {
  const db = openDatabase();
  try {
    const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
    if (result.changes !== 1) {
      console.error(`No registered account found for ${email}. Create the account before granting admin access.`);
      process.exitCode = 1;
    } else {
      console.log(`Admin access granted to ${email}. Sign out and back in to refresh the session.`);
    }
  } finally {
    db.close();
  }
}
