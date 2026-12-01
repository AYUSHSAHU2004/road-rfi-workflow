import { Link } from 'react-router-dom';
import { buttonClass } from './buttonClass.js';

/**
 * Link that looks like a Button.
 * @param {{ to: string | object, variant?: string, size?: string }} props
 */
export default function ButtonLink({ variant, size, className, ...props }) {
  return <Link className={buttonClass({ variant, size, className })} {...props} />;
}
