import type { ParsedSchema } from "@authzed/spicedb-parser-js";
import { Network, GitBranch } from "lucide-react";
import { useState } from "react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { RelationTuple as Relationship } from "@/spicedb-common/protodefs/core/v1/core_pb";

import RelationshipGraph from "./RelationshipGraph";
import SchemaGraph from "./SchemaGraph";

export interface TenantGraphProps {
  /**
   * schema is the parsed schema.
   */
  schema: ParsedSchema | undefined;

  /**
   * relationships are the test relationships for the schema.
   */
  relationships?: Relationship[] | undefined;
}

/**
 * TenantGraph renders a graphical view that toggles between relationships and schema.
 */
export default function TenantGraph({ schema, relationships }: TenantGraphProps) {
  const [viewMode, setViewMode] = useState("relationships");

  return (
    <div className="flex flex-col w-full h-full">
      <div className="shrink-0 px-2 py-1 border-b border-chrome-divider bg-background">
        <ToggleGroup
          value={viewMode}
          variant="outline"
          type="single"
          size="sm"
          // Clicking the selected item emits an empty value; one view is always shown.
          onValueChange={(value) => value && setViewMode(value)}
          aria-label="Visualizer view"
        >
          <ToggleGroupItem value="relationships" className="cursor-pointer px-2">
            <Network className="w-4 h-4" />
            Relationships
          </ToggleGroupItem>
          <ToggleGroupItem value="schema" className="cursor-pointer px-2">
            <GitBranch className="w-4 h-4" />
            Schema
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex-1 min-h-0">
        {viewMode === "relationships"
          ? schema && <RelationshipGraph schema={schema} relationships={relationships ?? []} />
          : schema && <SchemaGraph schema={schema} relationships={relationships} />}
      </div>
    </div>
  );
}
