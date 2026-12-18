// On the phone a login screen needs no <form>. The web build has its own
// version (FormShell.web.js) so Safari offers to save and fill the password.
export function FormShell({ children }) {
  return children;
}
