import { saveAs } from "file-saver";
import { fileDialog } from "file-select-dialog";
import {
  BookOpenText,
  CircleCheck,
  CircleX,
  Code,
  Download,
  File as FileIcon,
  Form,
  GitCompare,
  Grid3x3,
  MessageCircleWarning,
  Network,
  RefreshCw,
  Share2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useMemo, type ComponentProps, type ReactNode } from "react";
import sjcl from "sjcl";
import { toast } from "sonner";

import { AnnouncementBar } from "@/components/announcement-bar";
import { AuthSlot } from "@/components/auth-slot";
import { BreadcrumbPill } from "@/components/breadcrumb-pill";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import useCopyToClipboard from "@/hooks/use-copy-to-clipboard";
import { SharedDataV2 } from "@/schemas/share-data";

import DISCORD from "../assets/discord.svg?react";
import { useDocumentIdentity } from "../hooks/use-document-identity";
import { DiscordChatCrate } from "../playground-ui/DiscordChatCrate";
import { useGoogleAnalytics } from "../playground-ui/GoogleAnalyticsHook";
import { useAssistantStore } from "../services/assistant/store";
import {
  useLiveCheckService,
  type LiveCheckService,
  liveCheckItemToWatch,
} from "../services/check";
import AppConfig from "../services/configservice";
import { RelationshipsEditorType, useCookieService } from "../services/cookieservice";
import { DataStore, DataStoreItemKind, usePlaygroundDatastore } from "../services/datastore";
import { enumerateExpectedKeys, mergeExpectedKeys } from "../services/expectedkeys";
import { useHistoryStore } from "../services/history/historyStore";
import { readHistoryDocs, useHistoryRecorder } from "../services/history/useHistoryRecorder";
import { useLocalParseService } from "../services/localparse";
import { useProblemService } from "../services/problem";
import { ValidationResult, ValidationStatus, useValidationService } from "../services/validation";
import { createValidationYAML, normalizeValidationYAML } from "../services/validationfileformat";
import { Example, LoadExamples } from "../spicedb-common/examples";
import {
  useDeveloperService,
  type DeveloperService,
} from "../spicedb-common/services/developerservice";
import { useZedTerminalService } from "../spicedb-common/services/zedterminalservice";
import { parseValidationYAML } from "../spicedb-common/validationfileformat";

import { DatastoreRelationshipEditor } from "./DatastoreRelationshipEditor";
import { Drawer } from "./drawer/Drawer";
import { StatusStrip } from "./drawer/StatusStrip";
import { VisualizerDocument } from "./editor-groups/documents/Visualizer";
import { EditorGroups } from "./editor-groups/EditorGroups";
import { useEditorStore } from "./editor-groups/state";
import type { DocumentRef } from "./editor-groups/types";
import { EditorDisplay } from "./EditorDisplay";
import { AssistantPanel } from "./panels/assistant/AssistantPanel";
import { HistoryPanel } from "./panels/history/HistoryPanel";
import { ProblemsPanel } from "./panels/problems";
import { TerminalPanel } from "./panels/terminal";
import { WatchesPanel } from "./panels/watches";
import { DockActivityBar } from "./rightdock/DockActivityBar";
import { RightDock } from "./rightdock/RightDock";
import type { DockPanelId } from "./rightdock/state";
import { SchemaExplainToggle } from "./schemaAnnotations/SchemaExplainToggle";
import { Alert, AlertTitle } from "./ui/alert";
import { ValidateButton } from "./ValidationButton";

function useElementSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | undefined>();
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

type GridContainerProps = Omit<ComponentProps<typeof DatastoreRelationshipEditor>, "dimensions">;

function GridContainer(props: GridContainerProps) {
  const [ref, size] = useElementSize();
  return (
    <div ref={ref} className="h-full w-full">
      {size && <DatastoreRelationshipEditor {...props} dimensions={size} />}
    </div>
  );
}

enum SharingStatus {
  NOT_RUN = 0,
  SHARING = 1,
  SHARED = 2,
  SHARE_ERROR = 3,
}

export function FullPlayground() {
  return (
    <>
      <h1 className="sr-only">SpiceDB Playground</h1>
      <DiscordChatCrate
        serverId={AppConfig().discord.serverId}
        channelId={AppConfig().discord.channelId}
      />
      <ApolloedPlayground />
    </>
  );
}

function ApolloedPlayground() {
  const datastore = usePlaygroundDatastore();
  const developerService = useDeveloperService();
  const liveCheckService = useLiveCheckService(developerService, datastore, { persist: true });
  return (
    <ThemedAppView
      datastore={datastore}
      developerService={developerService}
      liveCheckService={liveCheckService}
    />
  );
}

export function ThemedAppView(props: {
  datastore: DataStore;
  developerService: DeveloperService;
  liveCheckService: LiveCheckService;
}) {
  const { pushEvent } = useGoogleAnalytics();

  const [sharingStatus, setSharingStatus] = useState<SharingStatus>(SharingStatus.NOT_RUN);
  const [confirmUpload, setConfirmUpload] = useState(false);
  const [confirmLoadExample, setConfirmLoadExample] = useState(false);
  const [chosenExample, setChosenExample] = useState<Example | null>(null);

  const datastore = props.datastore;

  const developerService = props.developerService;
  const liveCheckService = props.liveCheckService;
  const localParseService = useLocalParseService(datastore);
  const validationService = useValidationService(developerService, datastore);
  const problemService = useProblemService(localParseService, liveCheckService, validationService);
  const zedTerminalService = useZedTerminalService();
  const copy = useCopyToClipboard({ successMessage: "Share link copied to clipboard!" });

  const services = {
    localParseService,
    liveCheckService,
    validationService,
    problemService,
    developerService,
    zedTerminalService,
  };

  const aiEnabled = AppConfig().aiEnabled;
  const historyRecorder = useHistoryRecorder(datastore);

  // Loading a NEW document (example, share, or the blank "New" reset) clears the
  // AI chat and revision history that belonged to the previous document. Restores
  // (in-session undo) pass isRestore and do NOT trigger this.
  useEffect(() => {
    return datastore.registerReloadListener(() => {
      useAssistantStore.getState().reset();
      useHistoryStore.getState().clear();
      useHistoryStore.getState().record({
        source: "manual",
        label: "Loaded document",
        docs: readHistoryDocs(datastore),
      });
    });
  }, [datastore]);

  // History is always available; the assistant panel is only added when AI is enabled.
  const dockPanels: Partial<Record<DockPanelId, ReactNode>> = {
    history: <HistoryPanel datastore={datastore} />,
  };
  if (aiEnabled) {
    dockPanels.assistant = (
      <AssistantPanel services={services} datastore={datastore} history={historyRecorder} />
    );
  }

  const conductDownload = () => {
    const yamlContents = createValidationYAML(
      datastore,
      liveCheckService.items.map(liveCheckItemToWatch),
    );
    const bitArray = sjcl.hash.sha256.hash(yamlContents);
    const hash = sjcl.codec.hex.fromBits(bitArray).substring(0, 6);
    const blob = new Blob([yamlContents], { type: "text/yaml;charset=utf-8" });
    saveAs(blob, `authzed-download-${hash}.yaml`);
  };

  const conductUpload = async () => {
    // TODO: pause here
    const file = await fileDialog({
      multiple: false,
      strict: true,
      accept: ".yaml",
    });
    if (file) {
      pushEvent("load-yaml", {
        filename: file.name,
      });

      const contents = await file.text();
      const uploaded = parseValidationYAML(contents);
      if ("message" in uploaded) {
        toast.error("Could not load uploaded YAML", {
          description: `The uploaded validation YAML is invalid: ${uploaded.message}`,
        });
        return;
      }

      datastore.loadFromParsed(uploaded);
      services.liveCheckService.loadWatches(uploaded.checkWatches ?? []);
      datastoreUpdated();
    }
  };

  const formatSchema = () => {
    const schema = datastore.getSingletonByKind(DataStoreItemKind.SCHEMA).editableContents;
    const request = developerService.newRequest(schema, "");
    request?.formatSchema((result) => {
      datastore.update(
        datastore.getSingletonByKind(DataStoreItemKind.SCHEMA),
        result.formattedSchema,
      );
    });
    request?.execute();
  };

  const conductSharing = async () => {
    const shareApiEndpoint = AppConfig().shareApiEndpoint;

    setSharingStatus(SharingStatus.SHARING);

    const schema = datastore.getSingletonByKind(DataStoreItemKind.SCHEMA).editableContents!;
    const relationshipsYaml = datastore.getSingletonByKind(
      DataStoreItemKind.RELATIONSHIPS,
    ).editableContents!;
    const assertionsYaml = datastore.getSingletonByKind(
      DataStoreItemKind.ASSERTIONS,
    ).editableContents!;
    const validationYaml = datastore.getSingletonByKind(
      DataStoreItemKind.EXPECTED_RELATIONS,
    ).editableContents!;

    const checkWatches = liveCheckService.items.map(liveCheckItemToWatch);

    // Invoke sharing.
    try {
      const response = await fetch(`${shareApiEndpoint}/api/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          version: "2",
          schema,
          relationships_yaml: relationshipsYaml,
          assertions_yaml: assertionsYaml,
          validation_yaml: validationYaml,
          ...(checkWatches.length > 0 ? { check_watches: checkWatches } : {}),
        } satisfies SharedDataV2),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        toast.error("Error sharing", {
          description: errorData.error || "Failed to share playground",
        });
        setSharingStatus(SharingStatus.SHARE_ERROR);
        return;
      }

      const result = await response.json();
      const reference = result.hash;
      pushEvent("shared", {
        reference,
      });

      const newUrl = new URL(`/s/${reference}`, window.location.href);
      await copy(newUrl.href);

      setSharingStatus(SharingStatus.SHARED);
    } catch (error: unknown) {
      toast.error("Error sharing", {
        description: error instanceof Error ? error.message : "Failed to share playground",
      });
      setSharingStatus(SharingStatus.SHARE_ERROR);
      return;
    }
  };

  const datastoreUpdated = () => {
    if (sharingStatus !== SharingStatus.NOT_RUN) {
      setSharingStatus(SharingStatus.NOT_RUN);
    }
  };

  const onExampleChange = (ex: Example) => {
    if (!props.datastore.isModified()) {
      void loadExampleData(ex);
      return;
    }
    setChosenExample(ex);
    // Defer opening the dialog until the DropdownMenu close animation completes.
    // Opening a Radix AlertDialog synchronously inside a DropdownMenuItem click
    // causes both portals' layer/pointer-events management to run concurrently,
    // leaving a transparent, click-blocking overlay on the page after the dialog closes.
    setTimeout(() => setConfirmLoadExample(true));
  };

  const loadExampleData = async (ex: Example) => {
    pushEvent("load-example", {
      id: ex.id,
    });

    datastore.loadFromParsed(ex.data);
    datastore.setBaseline("example", ex.id);
    datastoreUpdated();

    services.liveCheckService.loadWatches(ex.data.checkWatches ?? []);
  };

  const [previousValidationForDiff, setPreviousValidationForDiff] = useState<string | undefined>(
    undefined,
  );

  const conductValidation = () => {
    validationService.conductValidation(() => {
      return false;
    });
  };

  const handleGenerateAndUpdate = (diff: boolean) => {
    if (previousValidationForDiff !== undefined) {
      setPreviousValidationForDiff(undefined);
      return;
    }

    setPreviousValidationForDiff(undefined);

    // Seed the document with every applicable key so SpiceDB has something to populate.
    // Without this, only keys the user already wrote get expected subjects filled in.
    const originalContents =
      datastore.getSingletonByKind(DataStoreItemKind.EXPECTED_RELATIONS).editableContents ?? "";
    // A schema our parser cannot read is not necessarily one SpiceDB cannot read — the two
    // parsers are versioned separately. Rather than refuse outright, fall back to populating
    // whatever keys the document already has. The warning is deferred until SpiceDB has
    // actually produced output: warning here would stack a warning on top of the error when
    // SpiceDB rejects the schema too, and would claim keys were populated before anything was.
    const keys = enumerateExpectedKeys(
      datastore.getSingletonByKind(DataStoreItemKind.SCHEMA).editableContents ?? "",
      datastore.getSingletonByKind(DataStoreItemKind.RELATIONSHIPS).editableContents ?? "",
    );
    const enumerationFailed = keys === undefined;

    const seededYaml = mergeExpectedKeys(originalContents, keys ?? []);
    if (seededYaml === undefined) {
      toast.error("Could not generate expected relations", {
        description: "Expected Relations must be a YAML map of keys to expected subjects.",
      });
      return;
    }

    validationService.conductValidation((_validated: boolean, result: ValidationResult) => {
      // Only the validation run produces this, so its absence means the populate failed —
      // an unreadable schema or relationships. A broken assertions document is deliberately
      // not treated as a failure here: it has no bearing on expected relations.
      //
      // The validation status is set before this callback runs, so bailing without a toast
      // would leave the UI reporting success having written nothing.
      if (!result.updatedValidationYaml) {
        toast.error("Could not generate expected relations", {
          description: "The schema and relationships could not be evaluated.",
        });
        return false;
      }

      let updatedYaml = "";
      try {
        updatedYaml = normalizeValidationYAML(result.updatedValidationYaml);
      } catch {
        // Distinct from the case above: there the user's input could not be read, here
        // SpiceDB's own output could not be. That is a playground bug, not something the
        // user can fix, so it should not read like the others.
        toast.error("Something went wrong generating expected relations", {
          description: "SpiceDB returned expected relations the playground could not parse.",
        });
        return false;
      }

      const expectedRelations = datastore.getSingletonByKind(DataStoreItemKind.EXPECTED_RELATIONS);

      // SpiceDB read the schema but we could not, so enumeration was skipped and the result
      // only covers keys already in the document. That combination is the signal for parser
      // skew — there is nothing in the developer API that reports it directly.
      //
      // Raised before the unchanged-result return below: "nothing changed" is the most likely
      // outcome when enumeration was skipped, and it is exactly when the user most needs
      // telling, since the button otherwise appears to have done nothing.
      if (enumerationFailed) {
        toast.warning("Expected relations may be incomplete", {
          description:
            "SpiceDB evaluated the schema, but the playground could not enumerate all relation " +
            "and permission keys. Existing keys were regenerated; missing keys may not have " +
            "been added.",
        });
      }

      if (!updatedYaml || updatedYaml === originalContents) {
        return false;
      }

      if (diff) {
        setPreviousValidationForDiff(originalContents);
      }

      datastore.update(expectedRelations, updatedYaml);
      datastoreUpdated();

      // Rerun validation to remove any errors.
      conductValidation();
      return false;
    }, seededYaml);
  };

  const handleAcceptDiff = () => {
    setPreviousValidationForDiff(undefined);
  };

  const handleRevertDiff = () => {
    if (previousValidationForDiff !== undefined) {
      const expectedRelations = datastore.getSingletonByKind(DataStoreItemKind.EXPECTED_RELATIONS);
      datastore.update(expectedRelations, previousValidationForDiff);

      datastoreUpdated();
      setPreviousValidationForDiff(undefined);

      // Rerun validation to remove any errors.
      conductValidation();
    }
  };

  const validationState = validationService.state;

  const isOutOfDate = props.datastore.isOutOfDate();
  const cookieService = useCookieService();

  const [relationshipsEditor, setRelationshipEditor] = useState<RelationshipsEditorType>(() => {
    if (services.problemService.invalidRelationships.length > 0) {
      return "code";
    }

    return cookieService.relationshipsEditorType;
  });
  const handleChangeRelationshipEditor = (value: string) => {
    if (value === "grid" && services.problemService.invalidRelationships.length > 0) {
      return;
    }

    if (value === "grid" || value === "code") {
      cookieService.setRelationshipsEditorType(value);
      setRelationshipEditor(value);
    }
  };

  const isReadOnly = sharingStatus === SharingStatus.SHARING || props.datastore.isOutOfDate();

  // TODO: this is a component.
  //
  // Each EditorDisplay is keyed by its document so switching tabs remounts it.
  // EditorDisplay registers its Monaco editor (and per-model state such as the
  // schema annotations) under the item it was mounted for; the documents below
  // render it at the same position, so without a key React would reuse one
  // instance and swap the model underneath that bookkeeping.
  const renderDocument = (active: DocumentRef): ReactNode => {
    if (active === "schema") {
      const item = datastore.getSingletonByKind(DataStoreItemKind.SCHEMA);
      return (
        <div className="flex flex-col h-full">
          <Toolbar>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button onClick={formatSchema} variant="outline" size="sm">
                  <Form />
                  Format
                </Button>
              </TooltipTrigger>
              <TooltipContent>Format the schema</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={() => useEditorStore.getState().showDocument("visualizer")}
                  variant="outline"
                  size="sm"
                >
                  <Network />
                  Visualize
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open the schema visualizer</TooltipContent>
            </Tooltip>
            <SchemaExplainToggle datastore={datastore} />
            <div className="ml-auto" />
            <DocLink
              title="Schema Development Guide"
              href="https://authzed.com/docs/spicedb/modeling/developing-a-schema"
            />
          </Toolbar>
          <div className="flex-1 min-h-0 relative">
            <div className="absolute inset-0">
              <EditorDisplay
                key={item.id}
                datastore={datastore}
                services={services}
                currentItem={item}
                isReadOnly={isReadOnly}
                datastoreUpdated={datastoreUpdated}
                defaultWidth="100%"
                defaultHeight="100%"
              />
            </div>
          </div>
        </div>
      );
    }

    if (active === "relationships") {
      const item = datastore.getSingletonByKind(DataStoreItemKind.RELATIONSHIPS);
      return (
        <div className="flex flex-col h-full">
          <Toolbar>
            <ToggleGroup
              value={relationshipsEditor}
              variant="outline"
              type="single"
              onValueChange={handleChangeRelationshipEditor}
              aria-label="relationship editor view"
              size="sm"
            >
              <ToggleGroupItem
                value="grid"
                aria-label="grid editor"
                title="Grid Editor"
                disabled={services.problemService.invalidRelationships.length > 0}
              >
                <Grid3x3 />
              </ToggleGroupItem>
              <ToggleGroupItem value="code" title="Text Editor" aria-label="code editor">
                <Code />
              </ToggleGroupItem>
            </ToggleGroup>
            <div className="ml-auto" />
            <DocLink
              title="Test Relationships Guide"
              href="https://authzed.com/docs/spicedb/modeling/developing-a-schema#creating-test-relationships"
            />
          </Toolbar>
          <div className="flex-1 min-h-0 relative">
            <div className="absolute inset-0">
              {relationshipsEditor === "grid" ? (
                <GridContainer
                  datastore={datastore}
                  services={services}
                  isReadOnly={isReadOnly}
                  datastoreUpdated={datastoreUpdated}
                />
              ) : (
                <EditorDisplay
                  key={item.id}
                  datastore={datastore}
                  services={services}
                  currentItem={item}
                  isReadOnly={isReadOnly}
                  datastoreUpdated={datastoreUpdated}
                  defaultWidth="100%"
                  defaultHeight="100%"
                />
              )}
            </div>
          </div>
        </div>
      );
    }

    if (active === "assertions") {
      const item = datastore.getSingletonByKind(DataStoreItemKind.ASSERTIONS);
      return (
        <div className="flex flex-col h-full">
          <Toolbar>
            <ValidateButton
              datastore={datastore}
              validationState={validationState}
              conductValidation={conductValidation}
              developerService={developerService}
            />
            <div className="ml-auto" />
            <DocLink
              title="Assertions Guide"
              href="https://authzed.com/docs/spicedb/modeling/developing-a-schema#assertions"
            />
          </Toolbar>
          <div className="flex-1 min-h-0 relative">
            <div className="absolute inset-0">
              <EditorDisplay
                key={item.id}
                datastore={datastore}
                services={services}
                currentItem={item}
                isReadOnly={isReadOnly}
                datastoreUpdated={datastoreUpdated}
                defaultWidth="100%"
                defaultHeight="100%"
              />
            </div>
          </div>
        </div>
      );
    }

    if (active === "expected") {
      const item = datastore.getSingletonByKind(DataStoreItemKind.EXPECTED_RELATIONS);
      return (
        <div className="flex flex-col h-full">
          <Toolbar>
            <ValidateButton
              datastore={datastore}
              validationState={validationState}
              conductValidation={conductValidation}
              developerService={developerService}
            />
            {previousValidationForDiff === undefined && (
              <ButtonGroup>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    developerService.state.status !== "ready" ||
                    validationState.status === ValidationStatus.RUNNING
                  }
                  onClick={() => handleGenerateAndUpdate(false)}
                >
                  <RefreshCw />
                  Re-Generate
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    developerService.state.status !== "ready" ||
                    validationState.status === ValidationStatus.RUNNING
                  }
                  onClick={() => handleGenerateAndUpdate(true)}
                >
                  <GitCompare />
                  Compute and Diff
                </Button>
              </ButtonGroup>
            )}
            {previousValidationForDiff !== undefined && (
              <ButtonGroup>
                <Button onClick={handleAcceptDiff} size="sm">
                  <CircleCheck />
                  Accept Update
                </Button>
                <Button variant="destructive" size="sm" onClick={handleRevertDiff}>
                  <CircleX />
                  Revert Update
                </Button>
              </ButtonGroup>
            )}
            <div className="ml-auto" />
            <DocLink
              title="Expected Relations Guide"
              href="https://authzed.com/docs/spicedb/modeling/developing-a-schema#expected-relations"
            />
          </Toolbar>
          <div className="flex-1 min-h-0 relative">
            <div className="absolute inset-0">
              <EditorDisplay
                key={item.id}
                datastore={datastore}
                services={services}
                currentItem={item}
                isReadOnly={isReadOnly}
                datastoreUpdated={datastoreUpdated}
                diff={previousValidationForDiff}
                defaultWidth="100%"
                defaultHeight="100%"
              />
            </div>
          </div>
        </div>
      );
    }

    if (active === "visualizer") {
      return <VisualizerDocument services={services} />;
    }

    return null;
  };

  const drawerPanels = {
    problems: <ProblemsPanel services={services} />,
    watches: <WatchesPanel services={services} datastore={datastore} />,
    terminal: <TerminalPanel services={services} datastore={datastore} />,
  };

  return (
    <div className="isolate flex h-screen w-screen flex-col overflow-hidden">
      <AnnouncementBar contentId="schedule-demo">
        Taking your schema to production? Walk through your permissions model with an AuthZed
        engineer.{" "}
        <a
          href="https://authzed.com/schedule-demo?utm_source=playground&utm_medium=announcement_bar&utm_campaign=schedule_demo"
          target="_blank"
          rel="noreferrer"
          className="font-medium underline underline-offset-4"
        >
          Book a session →
        </a>
      </AnnouncementBar>
      <DiscardConfirmationDialog
        open={confirmLoadExample}
        setOpen={setConfirmLoadExample}
        onConfirm={() => {
          if (chosenExample) {
            void loadExampleData(chosenExample);
          }
        }}
      />
      <DiscardConfirmationDialog
        open={confirmUpload}
        setOpen={setConfirmUpload}
        onConfirm={conductUpload}
      />
      {!WebAssembly && (
        <Alert variant="destructive">
          <CircleX />
          <AlertTitle>
            WebAssembly is disabled but is required for Playground debugging. All debugging tools
            will be disabled.
          </AlertTitle>
        </Alert>
      )}
      {isOutOfDate && (
        <Alert>
          <MessageCircleWarning />
          <AlertTitle>
            The contents of the Playground have been updated in another tab. Please close this
            Playground tab.
          </AlertTitle>
        </Alert>
      )}
      {/* === Top bar === */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-chrome-divider bg-chrome-topbar px-3 text-sm">
        <a
          href="https://authzed.com/spicedb"
          rel="noreferrer"
          target="_blank"
          className="flex items-center hover:opacity-90"
          aria-label="SpiceDB Playground"
          title="SpiceDB Playground"
        >
          <img src="/favicon.svg" alt="SpiceDB" className="size-7" />
        </a>
        <span className="text-muted-foreground/50 hidden md:inline">/</span>
        {!isOutOfDate && (
          <BreadcrumbDropdown datastore={datastore} onExampleChange={onExampleChange} />
        )}

        <div className="flex-1" />

        <ThemeToggle />

        {AppConfig().discord.inviteUrl && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild size="sm" variant="ghost">
                <a href={AppConfig().discord.inviteUrl} target="_blank" rel="noreferrer">
                  <DISCORD viewBox="0 0 71 55" style={{ height: "1em", width: "1em" }} />
                  <span className="hidden xl:inline">Discord</span>
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Discuss on Discord</TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild size="sm" variant="ghost">
              <a href="https://authzed.com/docs/" target="_blank" rel="noreferrer">
                <BookOpenText />
                <span className="hidden xl:inline">Docs</span>
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Docs</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant={sharingStatus === SharingStatus.SHARE_ERROR ? "destructive" : "default"}
              onClick={conductSharing}
              disabled={
                sharingStatus === SharingStatus.SHARING ||
                validationState.status === ValidationStatus.RUNNING
              }
              className="bg-chrome-soft-button hover:bg-chrome-soft-button/80 text-foreground"
            >
              {sharingStatus === SharingStatus.SHARE_ERROR ? <X /> : <Share2 />}
              Share
            </Button>
          </TooltipTrigger>
          <TooltipContent>Share</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              title="Download"
              onClick={conductDownload}
              disabled={
                sharingStatus === SharingStatus.SHARING ||
                validationState.status === ValidationStatus.RUNNING
              }
              className="bg-chrome-soft-button hover:bg-chrome-soft-button/80"
            >
              <Download />
              <span className="hidden xl:inline">Download</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Download as YAML</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              onClick={conductUpload}
              variant="ghost"
              title="Load from File"
              disabled={
                sharingStatus === SharingStatus.SHARING ||
                validationState.status === ValidationStatus.RUNNING
              }
              className="bg-chrome-soft-button hover:bg-chrome-soft-button/80"
            >
              <FileIcon />
              <span className="hidden xl:inline">Load From File</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Load workspace from a YAML file</TooltipContent>
        </Tooltip>

        <AuthSlot />
      </header>

      {/* === Editor groups (tab strip + content per group) === */}
      <div className="flex flex-1 min-h-0 flex-row">
        <div className="min-w-0 flex-1">
          <EditorGroups
            renderContent={renderDocument}
            tabDiagnostics={{
              schema: {
                errors: services.problemService.getErrorCount(DataStoreItemKind.SCHEMA),
                warnings: services.problemService.warnings.length,
              },
              relationships: {
                errors: services.problemService.getErrorCount(DataStoreItemKind.RELATIONSHIPS),
                warnings: 0,
              },
              assertions: {
                errors: services.problemService.getErrorCount(DataStoreItemKind.ASSERTIONS),
                warnings: 0,
              },
              expected: {
                errors: services.problemService.getErrorCount(DataStoreItemKind.EXPECTED_RELATIONS),
                warnings: 0,
              },
            }}
          />
        </div>
        <RightDock panels={dockPanels} />
        <DockActivityBar aiEnabled={aiEnabled} />
      </div>

      {/* === Bottom drawer (one panel at a time) === */}
      <Drawer panels={drawerPanels} />

      {/* === Status strip === */}
      <StatusStrip services={services} />
    </div>
  );
}

function BreadcrumbDropdown({
  datastore,
  onExampleChange,
}: {
  datastore: DataStore;
  onExampleChange: (example: Example) => void;
}) {
  const examples = useMemo(() => LoadExamples(), []);
  const identity = useDocumentIdentity(datastore, (id) => {
    const example = examples.find((e) => e.id === id);
    return example?.title;
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <BreadcrumbPill identity={identity} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-72">
          {examples.map((example) => (
            <DropdownMenuItem
              key={example.id}
              onClick={() => {
                onExampleChange(example);
              }}
            >
              {example.title}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            onClick={() => {
              datastore.load({
                schema: "definition user {}\n",
                relationshipsYaml: "",
                assertionsYaml: "",
                verificationYaml: "",
              });
              datastore.clearBaseline();
            }}
          >
            Reset to blank
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

const DiscardConfirmationDialog = ({
  open,
  setOpen,
  onConfirm,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  onConfirm: () => void;
}) => (
  <AlertDialog open={open} onOpenChange={setOpen}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
        <AlertDialogDescription>
          You have unsaved edits. Loading will replace your current schema, relationships, and
          assertions. Consider <b>Share</b> or <b>Download</b> first to keep a copy.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>Discard and Load</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const Toolbar = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 items-center gap-2 px-2 py-1 border-b border-chrome-divider">
    {children}
  </div>
);

const DocLink = ({ title, href }: { title: string; href: string }) => (
  <Button asChild variant="ghost" size="sm" title={title}>
    <a href={href} target="_blank" rel="noreferrer">
      <BookOpenText />
      <span className="hidden lg:inline">{title}</span>
    </a>
  </Button>
);
