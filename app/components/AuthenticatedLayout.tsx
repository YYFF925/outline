import { observer } from "mobx-react";
import * as React from "react";
import styled from "styled-components";
import { DragAndDropProvider } from "~/components/DragAndDrop";
import ErrorSuspended from "~/scenes/Errors/ErrorSuspended";
import { RightSidebarProvider } from "~/components/RightSidebarContext";
import { PortalShell } from "~/portal/PortalShell";
import { usePostLoginPath } from "~/hooks/useLastVisitedPath";
import useStores from "~/hooks/useStores";
import Logger from "~/utils/Logger";
import history from "~/utils/history";
import { homePath } from "~/utils/routeHelpers";
import { DocumentContextProvider } from "./DocumentContext";
import { PortalContext } from "./Portal";
import Presentation from "./Presentation";

interface Props {
  children?: React.ReactNode;
}

const LayoutHost = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
`;

const AuthenticatedLayout: React.FC<Props> = ({ children }: Props) => {
  const { auth } = useStores();
  const [layoutElement, setLayoutElement] =
    React.useState<HTMLDivElement | null>(null);
  const [spendPostLoginPath] = usePostLoginPath();

  React.useEffect(() => {
    const postLoginPath = spendPostLoginPath();
    if (postLoginPath) {
      try {
        history.replace(postLoginPath);
      } catch (err) {
        Logger.warn("Failed to navigate to post login path, falling back", {
          path: postLoginPath,
          error: err,
        });
        history.replace(homePath());
      }
    }
  }, [spendPostLoginPath]);

  if (auth.isSuspended) {
    return <ErrorSuspended />;
  }

  return (
    <DocumentContextProvider>
      <RightSidebarProvider>
        <PortalContext.Provider value={layoutElement}>
          <DragAndDropProvider>
            <LayoutHost ref={setLayoutElement}>
              <PortalShell>{children}</PortalShell>
              <Presentation />
            </LayoutHost>
          </DragAndDropProvider>
        </PortalContext.Provider>
      </RightSidebarProvider>
    </DocumentContextProvider>
  );
};

export default observer(AuthenticatedLayout);
