import type { SessionNotice } from "./session-notices"

export function noticeClass(notice: SessionNotice): string {
  switch (notice.kind) {
    case "instruction": return notice.classKey ?? "instructions"
    case "command-failed": return "tools.execute.shell"
    case "codemode": return "tools.execute.code"
    case "lead-handover": return "delegation.handover"
    case "lead-answer": return notice.answers.length ? "user.answer" : "user.feedback"
    case "page-answer": return notice.outcome === "ui-not-drawn" ? "interaction.page" : "user.answer"
    case "pull-request": return "integration.pull-request"
    case "extension-wait": return "automation.wait"
    case "plugin": return "integration.plugin"
    case "restart": return "session.restart"
    case "moved": return "session.location"
  }
}
