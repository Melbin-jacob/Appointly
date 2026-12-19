import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { PreviewPortal } from './PreviewPortal';

export const metadata: Metadata = { title: en.portal.preview.title };

/** Owner-only: the staff portal with sample data (Devon K.); nothing is saved. */
export default function PreviewPortalPage() {
  return <PreviewPortal />;
}
