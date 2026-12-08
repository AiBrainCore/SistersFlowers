import type { BoardStage } from "@/lib/order-board";
import { boardProgressFilled } from "@/lib/order-board";

export function OrderBoardProgress({
  stage,
  labels,
}: {
  stage: BoardStage;
  labels: [string, string, string, string];
}) {
  const filled = boardProgressFilled(stage);
  const cancelled = stage === "cancelled";

  return (
    <ol
      className={`admin-board-progress${cancelled ? " is-cancelled" : ""}`}
      aria-label="Order progress"
    >
      {labels.map((label, index) => {
        const done = !cancelled && filled > index;
        const current = !cancelled && filled === index + 1;
        return (
          <li
            key={label}
            className={
              done ? "done" : current ? "current" : cancelled ? "cancelled" : ""
            }
          >
            <span className="admin-board-dot" aria-hidden="true">
              {done ? "✓" : ""}
            </span>
            <span className="admin-board-step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
