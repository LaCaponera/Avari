// Web version of FormShell.js: a real <form> around the fields, so Safari
// and other browsers recognise a login (or a password change) and offer to
// save the password and fill it next time. display: contents keeps the
// layout exactly as React Native draws it.
export function FormShell({ children, onSubmit }) {
  return (
    <form
      style={{ display: 'contents' }}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      {children}
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>
  );
}
