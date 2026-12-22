"use client";

import type { AnchorHTMLAttributes } from "react";
import { trackOutbound, type OutboundAction, type OutboundTarget } from "@/lib/analytics";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & OutboundTarget & { action: OutboundAction };

/** A normal link to directions, a phone number or a website that records the click. */
export function TrackedOutboundLink({ action, restaurantId, address, state, children, ...anchor }: Props) {
  const record = () => trackOutbound(action, { restaurantId, address, state });
  return (
    <a
      {...anchor}
      onClick={record}
      onAuxClick={e => { if (e.button === 1) record(); }} // middle click opens a tab too
    >
      {children}
    </a>
  );
}
