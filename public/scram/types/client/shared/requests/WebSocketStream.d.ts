import { ScramjetClient } from "../../client";
import { type BareCompatibleWebSocket } from "@mercuryworkshop/proxy-transports";
export type FakeWebSocketStreamState = {
    url: string;
    barews: BareCompatibleWebSocket;
    /** The same states a `WebSocket` has, tracked here for the same reason. */
    readyState: number;
    opened: Promise<WebSocketOpenInfo>;
    closed: Promise<WebSocketCloseInfo>;
    /** https://websockets.spec.whatwg.org/#close-using-a-websocketcloseinfo */
    close: (code: number | null, reason: string) => void;
};
export declare const enabled: (client: ScramjetClient, self: Self) => boolean;
export default function (client: ScramjetClient, self: Self): void;
