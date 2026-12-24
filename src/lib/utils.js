import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const getEmails = (customer) => {
  if (!customer) return [];

  // If emails array exists and has items, return it
  if (customer.emails && Array.isArray(customer.emails) && customer.emails.length > 0) {
    return customer.emails;
  }

  // Fallback: try to parse email_id as JSON array
  if (customer.email_id) {
    try {
      const parsed = JSON.parse(customer.email_id);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return [customer.email_id];
  }

  // Final fallback: use email field if available
  if (customer.email) {
    return [customer.email];
  }

  return [];
};
