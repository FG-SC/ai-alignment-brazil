import {createNavigation} from 'next-intl/navigation';
import {routing} from './routing';

// Lightweight wrappers that localize pathnames and the locale prefix.
export const {Link, redirect, usePathname, useRouter, getPathname} =
  createNavigation(routing);
