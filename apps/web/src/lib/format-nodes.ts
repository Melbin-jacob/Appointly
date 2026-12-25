import { createElement, Fragment, type ReactNode } from 'react';

/** Like `format`, but values may be React nodes (e.g. links inside one translatable sentence). */
export function formatNodes(template: string, values: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return createElement(Fragment, { key: i }, key !== undefined && key in values ? values[key] : part);
  });
}
