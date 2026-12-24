import { DropdownMenuItem, DropdownMenuSeparator } from "@mino/ui/components/dropdown-menu";
import { markRead } from "@/entities/session";
import { bridgeSync } from "@/shared/api/bridge";
import { fileManagerName } from "@/shared/config/editors";
import { copyText } from "@/shared/lib/clipboard";
import { showError } from "@/shared/lib/toast";
import { useMino } from "@/shared/model/store";
import { removeProject } from "../api/removeProject";
import type { ProjectGroup } from "../model/groupSessions";

export function ProjectMenuItems({ group }: { group: ProjectGroup }) {
  const hosts = useMino((s) => s.hosts);
  const host = hosts.find(({ id }) => id === group.place?.host);
  const project = host?.projects.find(({ id }) => id === group.place?.project);
  const unread = group.items.filter(({ session, isOffline }) => session.is_unread && !isOffline);

  return (
    <>
      <DropdownMenuItem disabled={unread.length === 0} onClick={() => unread.forEach(markRead)}>
        Mark All as Read
      </DropdownMenuItem>
      {host && project && (
        <>
          <DropdownMenuSeparator />
          {host.isLocal && (
            <DropdownMenuItem onClick={() => void bridgeSync().openInEditor("finder", project.path).catch(showError)}>
              {`Show in ${fileManagerName(bridgeSync().platform)}`}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => copyText(project.path)}>Copy Path</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={group.items.length > 0} onClick={() => void removeProject(host.id, project)}>
            Remove Project
          </DropdownMenuItem>
        </>
      )}
    </>
  );
}
