import { SidebarTrigger, useSidebar } from "@mino/ui/components/sidebar";

export function SidebarToggle() {
  const { state, isMobile } = useSidebar();
  const isHidden = state === "collapsed" || isMobile;

  return isHidden ? <SidebarTrigger className="ml-15" /> : null;
}
