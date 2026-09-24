import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { AuthGuard } from '@/components/layout/AuthGuard';
import { NavigationProgress } from '@/components/layout/NavigationProgress';

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <div className="app-workspace flex h-screen overflow-hidden bg-background text-heading">
        <NavigationProgress />
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <Topbar />
          <main className="flex-1 overflow-y-auto bg-background pb-16 md:pb-0">
            {children}
          </main>
          <MobileNavigation />
        </div>
      </div>
    </AuthGuard>
  );
}
