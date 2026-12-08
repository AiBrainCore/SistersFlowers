"use client";

import { deleteStaffAction } from "@/app/admin/staff/actions";

export function StaffDeleteButton({
  id,
  label,
  confirmMessage,
}: {
  id: string;
  label: string;
  confirmMessage: string;
}) {
  return (
    <form
      action={deleteStaffAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        className="admin-btn secondary admin-btn-sm admin-staff-delete"
      >
        {label}
      </button>
    </form>
  );
}
