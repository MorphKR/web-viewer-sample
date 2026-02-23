/*
 * SPDX-FileCopyrightText: Copyright (c) 2024 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-NvidiaProprietary
 */
import React from "react";
import "./App.css";
import AppStream from "./AppStream";
import StreamConfig from "../stream.config.json";
import USDAsset from "./USDAsset";
import USDStage from "./USDStage";
import SectionControl, { SectionState } from "./SectionControl";

// ✅ FIX: headerHeight import 제거 (./App 에 export 없음 + 자기 자신 import 위험)
// - 상단 헤더가 실제로 있다면 값만 맞춰주면 됨(예: 56)
const headerHeight = 0;

interface USDAssetType {
  name: string;
  url: string;
}

interface USDPrimType {
  name?: string;
  path: string;
  children?: USDPrimType[];
}

export interface AppProps {
  sessionId: string;
  backendUrl: string;
  signalingserver: string;
  signalingport: number;
  mediaserver: string;
  mediaport: number;
  accessToken: string;
  onStreamFailed: () => void;
}

interface AppState {
  usdAssets: USDAssetType[];
  selectedUSDAsset: USDAssetType;
  usdPrims: USDPrimType[];
  selectedUSDPrims: Set<USDPrimType>;
  isKitReady: boolean;
  showStream: boolean;
  showUI: boolean;
  isLoading: boolean;
  loadingText: string;

  // ✅ Section Control
  sectionState: SectionState | null;
}

interface AppStreamMessageType {
  event_type: string;
  payload: any;
}

export default class App extends React.Component<AppProps, AppState> {
  private usdStageRef = React.createRef<USDStage>();
  private _callSeq = 1;

  constructor(props: AppProps) {
    super(props);

    const usdAssets: USDAssetType[] =
      StreamConfig.source === "stream"
        ? [
            { name: "Sample 1", url: "${omni.usd_viewer.samples}/samples_data/stage01.usd" },
            { name: "Sample 2", url: "${omni.usd_viewer.samples}/samples_data/stage02.usd" },
          ]
        : [
            { name: "Sample 1", url: "./samples/stage01.usd" },
            { name: "Sample 2", url: "./samples/stage02.usd" },
          ];

    this.state = {
      usdAssets,
      selectedUSDAsset: usdAssets[0],
      usdPrims: [],
      selectedUSDPrims: new Set<USDPrimType>(),
      isKitReady: false,
      showStream: false,
      showUI: false,
      loadingText:
        StreamConfig.source === "gfn"
          ? "Log in to GeForce NOW to view stream"
          : StreamConfig.source === "stream"
          ? "Waiting for stream to initialize"
          : "Waiting for stream to begin",
      isLoading: StreamConfig.source === "stream" ? true : false,

      sectionState: null,
    };
  }

  // =========================
  // Common send helpers
  // =========================
  private _nextCallId(): number {
    const id = this._callSeq;
    this._callSeq += 1;
    return id;
  }

  private _sendToKit(event_type: string, payload: any): void {
    const message: AppStreamMessageType = { event_type, payload };
    AppStream.sendMessage(JSON.stringify(message));
  }

  // =========================
  // Section Control bridge
  // =========================
  private _sectionGet(): void {
    const id = this._nextCallId();
    this._sendToKit("section_get_request", { id });
  }

  private _sectionSetAll(next: SectionState): void {
    const id = this._nextCallId();
    this._sendToKit("section_set_all_request", {
      id,
      enabled: !!next.enabled,
      axis: String(next.axis || "X"),
      flip: !!next.flip,
      offset: Number(next.offset ?? 0),
    });
  }

  private _queryLoadingState(): void {
    this._sendToKit("loadingStateQuery", {});
  }

  private _onStreamStarted(): void {
    this._pollForKitReady();
  }

  async _pollForKitReady() {
    if (this.state.isKitReady === true) return;

    console.info("polling Kit availability");
    this._queryLoadingState();
    setTimeout(() => this._pollForKitReady(), 3000);
  }

  private _getAsset(path: string): USDAssetType {
    if (!path) return { name: "", url: "" };

    const getFileNameFromPath = (p: string): string | undefined => p.split(/[/\\]/).pop();

    for (const asset of this.state.usdAssets) {
      if (getFileNameFromPath(asset.url) === getFileNameFromPath(path)) return asset;
    }
    return { name: "", url: "" };
  }

  private _onLoggedIn(userId: string): void {
    if (StreamConfig.source === "gfn") {
      console.info(`Logged in to GeForce NOW as ${userId}`);
      this.setState({ loadingText: "Waiting for stream to begin", isLoading: false });
    }
  }

  private _openSelectedAsset(): void {
    this.setState({ loadingText: "Loading Asset...", showStream: false, isLoading: true });
    this.setState({ usdPrims: [], selectedUSDPrims: new Set<USDPrimType>() });
    this.usdStageRef.current?.resetExpandedIds();

    console.log(`Sending request to open asset: ${this.state.selectedUSDAsset.url}.`);
    this._sendToKit("openStageRequest", { url: this.state.selectedUSDAsset.url });
  }

  private _onSelectUSDAsset(usdAsset: USDAssetType): void {
    console.log(`Asset selected: ${usdAsset.name}.`);
    this.setState({ selectedUSDAsset: usdAsset }, () => {
      this._openSelectedAsset();
    });
  }

  private _getChildren(usdPrim: USDPrimType | null = null): void {
    console.log(`Requesting children for path: ${usdPrim ? usdPrim.path : "/World"}.`);
    this._sendToKit("getChildrenRequest", {
      prim_path: usdPrim ? usdPrim.path : "/World",
      filters: ["USDGeom"],
    });
  }

  private _makePickable(usdPrims: USDPrimType[]): void {
    const paths: string[] = usdPrims.map((prim) => prim.path);
    console.log(`Sending request to make prims pickable: ${paths}.`);
    this._sendToKit("makePrimsPickable", { paths });
  }

  private _onSelectUSDPrims(selectedUsdPrims: Set<USDPrimType>): void {
    this.setState({ selectedUSDPrims: selectedUsdPrims });

    const paths: string[] = Array.from(selectedUsdPrims).map((obj) => obj.path);
    this._sendToKit("selectPrimsRequest", { paths });

    selectedUsdPrims.forEach((usdPrim) => this._onFillUSDPrim(usdPrim));
  }

  private _onStageReset(): void {
    this.setState({ selectedUSDPrims: new Set<USDPrimType>() });
    this._sendToKit("selectPrimsRequest", { paths: [] });
    this._sendToKit("resetStage", {});
  }

  private _onFillUSDPrim(usdPrim: USDPrimType): void {
    if (usdPrim !== null && "children" in usdPrim && !Array.isArray(usdPrim.children)) {
      this._getChildren(usdPrim);
    }
  }

  private _findUSDPrimByPath(path: string, array: USDPrimType[] = this.state.usdPrims): USDPrimType | null {
    if (!Array.isArray(array)) return null;

    for (const obj of array) {
      if (obj.path === path) return obj;
      if (obj.children && obj.children.length > 0) {
        const found = this._findUSDPrimByPath(path, obj.children);
        if (found) return found;
      }
    }
    return null;
  }

  private _handleCustomEvent(event: any): void {
    if (!event) return;

    // fallback: sometimes payload is JSON string in event.data
    const parsedFromData = (() => {
      try {
        if (typeof event.data === "string") return JSON.parse(event.data);
      } catch {}
      return null;
    })();

    // unify getter
    const evtType: string | undefined = event.event_type ?? parsedFromData?.event_type;
    const payload: any = event.payload ?? parsedFromData?.payload;

    if (!evtType) return;

    if (evtType === "openedStageResult") {
      if (payload?.result === "success") this._queryLoadingState();
      else console.error("Kit App communicates there was an error loading: " + payload?.url);
      return;
    }

    if (evtType === "loadingStateResponse") {
      if (this.state.isKitReady === false) {
        console.info("Kit is ready to load assets");
        this.setState({ isKitReady: true });
        this._queryLoadingState();
        return;
      }

      const usdAsset: USDAssetType = this._getAsset(payload?.url);
      const isStageValid: boolean = !!(usdAsset.name && usdAsset.url);

      if (isStageValid && usdAsset !== undefined && this.state.selectedUSDAsset !== usdAsset) {
        this.setState({ selectedUSDAsset: usdAsset });
      }

      if (!payload?.url) {
        this._openSelectedAsset();
        return;
      }

      if (!isStageValid && payload?.loading_state === "idle") {
        console.log(`The loaded asset ${payload?.url} is invalid.`);
        this._openSelectedAsset();
        return;
      }

      if (isStageValid && payload?.loading_state === "idle") {
        this._getChildren();
        this.setState(
          { showStream: true, loadingText: "Asset loaded", showUI: true, isLoading: false },
          () => this._sectionGet()
        );
        return;
      }
      return;
    }

    if (evtType === "updateProgressActivity") {
      if (this.state.loadingText !== "Loading Asset...") this.setState({ loadingText: "Loading Asset...", isLoading: true });
      return;
    }

    if (evtType === "stageSelectionChanged") {
      if (!Array.isArray(payload?.prims) || payload?.prims?.length === 0) {
        this.setState({ selectedUSDPrims: new Set<USDPrimType>() });
      } else {
        const usdPrimsToSelect: Set<USDPrimType> = new Set<USDPrimType>();
        payload.prims.forEach((obj: any) => {
          const result = this._findUSDPrimByPath(obj);
          if (result) usdPrimsToSelect.add(result);
        });
        this.setState({ selectedUSDPrims: usdPrimsToSelect });
      }
      return;
    }

    if (evtType === "getChildrenResponse") {
      const prim_path = payload?.prim_path;
      const children = payload?.children;
      const usdPrim = this._findUSDPrimByPath(prim_path);

      if (usdPrim === null) this.setState({ usdPrims: children });
      else {
        usdPrim.children = children;
        this.setState({ usdPrims: this.state.usdPrims });
      }

      if (Array.isArray(children)) this._makePickable(children);
      return;
    }

    // ✅ Section responses
    if (evtType === "section_get_response") {
      if (payload?.response) this.setState({ sectionState: payload.response as SectionState });
      else if (payload?.error) console.error("section_get_response error:", payload.error);
      return;
    }

    if (evtType === "section_set_all_response") {
      if (payload?.response) this.setState({ sectionState: payload.response as SectionState });
      else if (payload?.error) console.error("section_set_all_response error:", payload.error);
      return;
    }
  }

  private _handleAppStreamFocus(): void {
    console.log("User is interacting in streamed viewer");
  }

  private _handleAppStreamBlur(): void {
    console.log("User is not interacting in streamed viewer");
  }

  render() {
    const sidebarWidth = 300;

    return (
      <div style={{ position: "absolute", top: headerHeight, width: "100%", height: "100%" }}>
        <div
          style={{
            position: "absolute",
            height: `calc(100% - ${headerHeight}px)`,
            width: `calc(100% - ${sidebarWidth}px)`,
          }}
        >
          {!this.state.showStream && (
            <div className="loading-indicator-label">
              {this.state.loadingText}
              <div
                className="spinner-border"
                role="status"
                style={{ marginTop: 10, visibility: this.state.isLoading ? "visible" : "hidden" }}
              />
            </div>
          )}

          <AppStream
            sessionId={this.props.sessionId}
            backendUrl={this.props.backendUrl}
            signalingserver={this.props.signalingserver}
            signalingport={this.props.signalingport}
            mediaserver={this.props.mediaserver}
            mediaport={this.props.mediaport}
            accessToken={this.props.accessToken}
            onStarted={() => this._onStreamStarted()}
            onFocus={() => this._handleAppStreamFocus()}
            onBlur={() => this._handleAppStreamBlur()}
            style={{ position: "relative", visibility: this.state.showStream ? "visible" : "hidden" }}
            onLoggedIn={(userId) => this._onLoggedIn(userId)}
            handleCustomEvent={(event) => this._handleCustomEvent(event)}
            onStreamFailed={this.props.onStreamFailed}
          />
        </div>

        {this.state.showUI && (
          <>
            <USDAsset
              usdAssets={this.state.usdAssets}
              selectedAssetUrl={this.state.selectedUSDAsset?.url}
              onSelectUSDAsset={(value) => this._onSelectUSDAsset(value)}
              width={sidebarWidth}
            />

            <USDStage
              ref={this.usdStageRef}
              width={sidebarWidth}
              usdPrims={this.state.usdPrims}
              onSelectUSDPrims={(value) => this._onSelectUSDPrims(value)}
              selectedUSDPrims={this.state.selectedUSDPrims}
              fillUSDPrim={(value) => this._onFillUSDPrim(value)}
              onReset={() => this._onStageReset()}
            />

            <SectionControl
              width={sidebarWidth}
              value={this.state.sectionState}
              onRefresh={() => this._sectionGet()}
              onApplyAll={(next) => this._sectionSetAll(next)}
            />
          </>
        )}
      </div>
    );
  }
}