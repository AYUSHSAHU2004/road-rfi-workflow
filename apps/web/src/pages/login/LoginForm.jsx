import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import Field from '../../components/ui/Field.jsx';
import { Input } from '../../components/ui/inputs.jsx';

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

/** Returns what is missing, by field; empty when the form can be sent. */
function findErrors({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Enter your email';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email';
  if (!password) errors.password = 'Enter your password';
  return errors;
}

/**
 * Email and password. A field shows its error once it was left or the form was sent.
 * @param {{ loading: boolean, onSubmit: (email: string, password: string) => void }} props
 */
export default function LoginForm({ loading, onSubmit }) {
  const [values, setValues] = useState({ email: '', password: '' });
  const [touched, setTouched] = useState({});
  const errors = findErrors(values);

  const handleSubmit = (event) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    if (Object.keys(errors).length === 0) onSubmit(values.email.trim(), values.password);
  };

  /** Props that connect an input with the state of the form. */
  const bind = (name) => ({
    name,
    value: values[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
    onBlur: () => setTouched({ ...touched, [name]: true }),
  });

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <Field label="Email" error={touched.email ? errors.email : undefined}>
        {(props) => <Input type="email" autoComplete="username" {...bind('email')} {...props} />}
      </Field>
      <Field label="Password" error={touched.password ? errors.password : undefined}>
        {(props) => (
          <Input type="password" autoComplete="current-password" {...bind('password')} {...props} />
        )}
      </Field>
      <Button type="submit" loading={loading} className="w-full">
        Log in
      </Button>
    </form>
  );
}
