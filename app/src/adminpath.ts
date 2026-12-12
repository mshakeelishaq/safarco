// The admin page is at a private address, not /admin. Only the address's SHA-256 is kept here, so the
// address itself never appears in the site's code; /admin and every other address show "Page not found".
// A hidden address only keeps out casual visitors: the real lock is the admin sign-in and the database rules
// (only emails in the Supabase "admins" table can read or change anything).
// To move it: pick a new address starting with /, then put its hash here:
//   node -e "console.log(require('crypto').createHash('sha256').update('/your-new-address').digest('hex'))"
// and add https://www.safarco.pk/your-new-address to Supabase → Authentication → URL Configuration → Redirect URLs.
export const ADMIN_PATH_SHA256 = 'ab0632cf4533b0391841098986456688a7d9373a50e5822c9af1191ebfb2f48c';

/** Whether this address is the admin page. Needs a secure page (https or localhost). */
export async function isAdminPath(path: string): Promise<boolean> {
  try {
    if (!globalThis.crypto?.subtle) return false;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('') === ADMIN_PATH_SHA256;
  } catch { return false; }
}
