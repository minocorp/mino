import {
  FileIcon,
  FolderIcon,
  HomeIcon,
  LayoutGridIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";

import preview from "../../.storybook/preview";
import { Avatar, AvatarFallback } from "./avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "./breadcrumb";
import { Separator } from "./separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./sidebar";

const primaryItems = [
  { title: "Home", icon: HomeIcon, badge: "12", active: true },
  { title: "Projects", icon: FolderIcon, badge: "3", active: false },
  { title: "Documents", icon: FileIcon, badge: undefined, active: false },
  { title: "Settings", icon: SettingsIcon, badge: undefined, active: false },
];

const meta = preview.meta({
  title: "Layout/Sidebar",
  component: Sidebar,
  parameters: {
    layout: "fullscreen",
    docs: { story: { inline: false, iframeHeight: "560px" } },
  },
});

function BrandHeader() {
  return (
    <SidebarHeader>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" tooltip="Acme" render={<a href="#home" />}>
            <div className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <LayoutGridIcon />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">Acme</span>
              <span className="truncate text-xs">Workspace</span>
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
  );
}

function UserFooter() {
  return (
    <SidebarFooter>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" tooltip="Alex Kim" render={<a href="#account" />}>
            <Avatar size="sm">
              <AvatarFallback>AK</AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">Alex Kim</span>
              <span className="truncate text-xs">alex@example.com</span>
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  );
}

function MainMenu() {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Workspace</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {primaryItems.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                isActive={item.active}
                tooltip={item.title}
                render={<a href={`#${item.title.toLowerCase()}`} />}
              >
                <item.icon />
                <span>{item.title}</span>
              </SidebarMenuButton>
              {item.badge ? (
                <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>
              ) : null}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function PageContent({ title }: { title: string }) {
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4 self-center" />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </header>
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="rounded-xl border p-4 text-sm">
          Welcome back. You have 3 active projects and 2 new notifications.
        </div>
        <div className="rounded-xl border p-4 text-sm">
          Quarterly report, design review, and 10 other documents were
          updated this week.
        </div>
        <div className="min-h-32 flex-1 rounded-xl bg-muted/50" />
      </div>
    </>
  );
}

export const AppShell = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar>
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Home" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const Floating = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar variant="floating">
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Home" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const Inset = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar variant="inset">
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Home" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const CollapsedToIcons = meta.story({
  render: () => (
    <SidebarProvider defaultOpen={false}>
      <Sidebar collapsible="icon">
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Projects" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const IconCollapsibleExpanded = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Documents" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const WithSubmenuAndGroupAction = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar>
        <BrandHeader />
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Projects</SidebarGroupLabel>
            <SidebarGroupAction aria-label="Add project">
              <PlusIcon />
            </SidebarGroupAction>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive render={<a href="#projects" />}>
                    <FolderIcon />
                    <span>All projects</span>
                  </SidebarMenuButton>
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton render={<a href="#active" />}>
                        <span>Active</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton render={<a href="#planned" />}>
                        <span>Planned</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton render={<a href="#archived" />}>
                        <span>Archived</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <UserFooter />
      </Sidebar>
      <SidebarInset>
        <PageContent title="All projects" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const Loading = meta.story({
  render: () => (
    <SidebarProvider>
      <Sidebar>
        <BrandHeader />
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {[0, 1, 2, 3].map((row) => (
                  <SidebarMenuItem key={row}>
                    <SidebarMenuSkeleton showIcon />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <UserFooter />
      </Sidebar>
      <SidebarInset>
        <PageContent title="Loading" />
      </SidebarInset>
    </SidebarProvider>
  ),
});

export const FloatingRight = meta.story({
  render: () => (
    <SidebarProvider>
      <SidebarInset>
        <PageContent title="Settings" />
      </SidebarInset>
      <Sidebar side="right" variant="floating">
        <BrandHeader />
        <SidebarContent>
          <MainMenu />
        </SidebarContent>
        <UserFooter />
      </Sidebar>
    </SidebarProvider>
  ),
});
