var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/_internal/utils.mjs
// @__NO_SIDE_EFFECTS__
function createNotImplementedError(name) {
  return new Error(`[unenv] ${name} is not implemented yet!`);
}
// @__NO_SIDE_EFFECTS__
function notImplemented(name) {
  const fn = /* @__PURE__ */ __name(() => {
    throw /* @__PURE__ */ createNotImplementedError(name);
  }, "fn");
  return Object.assign(fn, { __unenv__: true });
}
var init_utils = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/_internal/utils.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(createNotImplementedError, "createNotImplementedError");
    __name(notImplemented, "notImplemented");
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/perf_hooks/performance.mjs
var _timeOrigin, _performanceNow, nodeTiming, PerformanceEntry, PerformanceMark, PerformanceMeasure, PerformanceResourceTiming, PerformanceObserverEntryList, Performance, PerformanceObserver, performance2;
var init_performance = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/perf_hooks/performance.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_utils();
    _timeOrigin = globalThis.performance?.timeOrigin ?? Date.now();
    _performanceNow = globalThis.performance?.now ? globalThis.performance.now.bind(globalThis.performance) : () => Date.now() - _timeOrigin;
    nodeTiming = {
      name: "node",
      entryType: "node",
      startTime: 0,
      duration: 0,
      nodeStart: 0,
      v8Start: 0,
      bootstrapComplete: 0,
      environment: 0,
      loopStart: 0,
      loopExit: 0,
      idleTime: 0,
      uvMetricsInfo: {
        loopCount: 0,
        events: 0,
        eventsWaiting: 0
      },
      detail: void 0,
      toJSON() {
        return this;
      }
    };
    PerformanceEntry = class {
      static {
        __name(this, "PerformanceEntry");
      }
      __unenv__ = true;
      detail;
      entryType = "event";
      name;
      startTime;
      constructor(name, options) {
        this.name = name;
        this.startTime = options?.startTime || _performanceNow();
        this.detail = options?.detail;
      }
      get duration() {
        return _performanceNow() - this.startTime;
      }
      toJSON() {
        return {
          name: this.name,
          entryType: this.entryType,
          startTime: this.startTime,
          duration: this.duration,
          detail: this.detail
        };
      }
    };
    PerformanceMark = class PerformanceMark2 extends PerformanceEntry {
      static {
        __name(this, "PerformanceMark");
      }
      entryType = "mark";
      constructor() {
        super(...arguments);
      }
      get duration() {
        return 0;
      }
    };
    PerformanceMeasure = class extends PerformanceEntry {
      static {
        __name(this, "PerformanceMeasure");
      }
      entryType = "measure";
    };
    PerformanceResourceTiming = class extends PerformanceEntry {
      static {
        __name(this, "PerformanceResourceTiming");
      }
      entryType = "resource";
      serverTiming = [];
      connectEnd = 0;
      connectStart = 0;
      decodedBodySize = 0;
      domainLookupEnd = 0;
      domainLookupStart = 0;
      encodedBodySize = 0;
      fetchStart = 0;
      initiatorType = "";
      name = "";
      nextHopProtocol = "";
      redirectEnd = 0;
      redirectStart = 0;
      requestStart = 0;
      responseEnd = 0;
      responseStart = 0;
      secureConnectionStart = 0;
      startTime = 0;
      transferSize = 0;
      workerStart = 0;
      responseStatus = 0;
    };
    PerformanceObserverEntryList = class {
      static {
        __name(this, "PerformanceObserverEntryList");
      }
      __unenv__ = true;
      getEntries() {
        return [];
      }
      getEntriesByName(_name, _type) {
        return [];
      }
      getEntriesByType(type) {
        return [];
      }
    };
    Performance = class {
      static {
        __name(this, "Performance");
      }
      __unenv__ = true;
      timeOrigin = _timeOrigin;
      eventCounts = /* @__PURE__ */ new Map();
      _entries = [];
      _resourceTimingBufferSize = 0;
      navigation = void 0;
      timing = void 0;
      timerify(_fn, _options) {
        throw createNotImplementedError("Performance.timerify");
      }
      get nodeTiming() {
        return nodeTiming;
      }
      eventLoopUtilization() {
        return {};
      }
      markResourceTiming() {
        return new PerformanceResourceTiming("");
      }
      onresourcetimingbufferfull = null;
      now() {
        if (this.timeOrigin === _timeOrigin) {
          return _performanceNow();
        }
        return Date.now() - this.timeOrigin;
      }
      clearMarks(markName) {
        this._entries = markName ? this._entries.filter((e) => e.name !== markName) : this._entries.filter((e) => e.entryType !== "mark");
      }
      clearMeasures(measureName) {
        this._entries = measureName ? this._entries.filter((e) => e.name !== measureName) : this._entries.filter((e) => e.entryType !== "measure");
      }
      clearResourceTimings() {
        this._entries = this._entries.filter((e) => e.entryType !== "resource" || e.entryType !== "navigation");
      }
      getEntries() {
        return this._entries;
      }
      getEntriesByName(name, type) {
        return this._entries.filter((e) => e.name === name && (!type || e.entryType === type));
      }
      getEntriesByType(type) {
        return this._entries.filter((e) => e.entryType === type);
      }
      mark(name, options) {
        const entry = new PerformanceMark(name, options);
        this._entries.push(entry);
        return entry;
      }
      measure(measureName, startOrMeasureOptions, endMark) {
        let start;
        let end;
        if (typeof startOrMeasureOptions === "string") {
          start = this.getEntriesByName(startOrMeasureOptions, "mark")[0]?.startTime;
          end = this.getEntriesByName(endMark, "mark")[0]?.startTime;
        } else {
          start = Number.parseFloat(startOrMeasureOptions?.start) || this.now();
          end = Number.parseFloat(startOrMeasureOptions?.end) || this.now();
        }
        const entry = new PerformanceMeasure(measureName, {
          startTime: start,
          detail: {
            start,
            end
          }
        });
        this._entries.push(entry);
        return entry;
      }
      setResourceTimingBufferSize(maxSize) {
        this._resourceTimingBufferSize = maxSize;
      }
      addEventListener(type, listener, options) {
        throw createNotImplementedError("Performance.addEventListener");
      }
      removeEventListener(type, listener, options) {
        throw createNotImplementedError("Performance.removeEventListener");
      }
      dispatchEvent(event) {
        throw createNotImplementedError("Performance.dispatchEvent");
      }
      toJSON() {
        return this;
      }
    };
    PerformanceObserver = class {
      static {
        __name(this, "PerformanceObserver");
      }
      __unenv__ = true;
      static supportedEntryTypes = [];
      _callback = null;
      constructor(callback) {
        this._callback = callback;
      }
      takeRecords() {
        return [];
      }
      disconnect() {
        throw createNotImplementedError("PerformanceObserver.disconnect");
      }
      observe(options) {
        throw createNotImplementedError("PerformanceObserver.observe");
      }
      bind(fn) {
        return fn;
      }
      runInAsyncScope(fn, thisArg, ...args) {
        return fn.call(thisArg, ...args);
      }
      asyncId() {
        return 0;
      }
      triggerAsyncId() {
        return 0;
      }
      emitDestroy() {
        return this;
      }
    };
    performance2 = globalThis.performance && "addEventListener" in globalThis.performance ? globalThis.performance : new Performance();
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/perf_hooks.mjs
var init_perf_hooks = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/perf_hooks.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_performance();
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/@cloudflare/unenv-preset/dist/runtime/polyfill/performance.mjs
var init_performance2 = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/@cloudflare/unenv-preset/dist/runtime/polyfill/performance.mjs"() {
    init_perf_hooks();
    if (!("__unenv__" in performance2)) {
      const proto = Performance.prototype;
      for (const key of Object.getOwnPropertyNames(proto)) {
        if (key !== "constructor" && !(key in performance2)) {
          const desc = Object.getOwnPropertyDescriptor(proto, key);
          if (desc) {
            Object.defineProperty(performance2, key, desc);
          }
        }
      }
    }
    globalThis.performance = performance2;
    globalThis.Performance = Performance;
    globalThis.PerformanceEntry = PerformanceEntry;
    globalThis.PerformanceMark = PerformanceMark;
    globalThis.PerformanceMeasure = PerformanceMeasure;
    globalThis.PerformanceObserver = PerformanceObserver;
    globalThis.PerformanceObserverEntryList = PerformanceObserverEntryList;
    globalThis.PerformanceResourceTiming = PerformanceResourceTiming;
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs
var hrtime;
var init_hrtime = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    hrtime = /* @__PURE__ */ Object.assign(/* @__PURE__ */ __name(function hrtime2(startTime) {
      const now = Date.now();
      const seconds = Math.trunc(now / 1e3);
      const nanos = now % 1e3 * 1e6;
      if (startTime) {
        let diffSeconds = seconds - startTime[0];
        let diffNanos = nanos - startTime[0];
        if (diffNanos < 0) {
          diffSeconds = diffSeconds - 1;
          diffNanos = 1e9 + diffNanos;
        }
        return [diffSeconds, diffNanos];
      }
      return [seconds, nanos];
    }, "hrtime"), { bigint: /* @__PURE__ */ __name(function bigint() {
      return BigInt(Date.now() * 1e6);
    }, "bigint") });
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs
var ReadStream;
var init_read_stream = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    ReadStream = class {
      static {
        __name(this, "ReadStream");
      }
      fd;
      isRaw = false;
      isTTY = false;
      constructor(fd) {
        this.fd = fd;
      }
      setRawMode(mode) {
        this.isRaw = mode;
        return this;
      }
    };
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs
var WriteStream;
var init_write_stream = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    WriteStream = class {
      static {
        __name(this, "WriteStream");
      }
      fd;
      columns = 80;
      rows = 24;
      isTTY = false;
      constructor(fd) {
        this.fd = fd;
      }
      clearLine(dir, callback) {
        callback && callback();
        return false;
      }
      clearScreenDown(callback) {
        callback && callback();
        return false;
      }
      cursorTo(x, y, callback) {
        callback && typeof callback === "function" && callback();
        return false;
      }
      moveCursor(dx, dy, callback) {
        callback && callback();
        return false;
      }
      getColorDepth(env2) {
        return 1;
      }
      hasColors(count, env2) {
        return false;
      }
      getWindowSize() {
        return [this.columns, this.rows];
      }
      write(str, encoding, cb) {
        if (str instanceof Uint8Array) {
          str = new TextDecoder().decode(str);
        }
        try {
          console.log(str);
        } catch {
        }
        cb && typeof cb === "function" && cb();
        return false;
      }
    };
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/tty.mjs
var init_tty = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/tty.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_read_stream();
    init_write_stream();
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/node-version.mjs
var NODE_VERSION;
var init_node_version = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/node-version.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    NODE_VERSION = "22.14.0";
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/process.mjs
import { EventEmitter } from "node:events";
var Process;
var init_process = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/unenv/dist/runtime/node/internal/process/process.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_tty();
    init_utils();
    init_node_version();
    Process = class _Process extends EventEmitter {
      static {
        __name(this, "Process");
      }
      env;
      hrtime;
      nextTick;
      constructor(impl) {
        super();
        this.env = impl.env;
        this.hrtime = impl.hrtime;
        this.nextTick = impl.nextTick;
        for (const prop of [...Object.getOwnPropertyNames(_Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
          const value = this[prop];
          if (typeof value === "function") {
            this[prop] = value.bind(this);
          }
        }
      }
      // --- event emitter ---
      emitWarning(warning, type, code) {
        console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
      }
      emit(...args) {
        return super.emit(...args);
      }
      listeners(eventName) {
        return super.listeners(eventName);
      }
      // --- stdio (lazy initializers) ---
      #stdin;
      #stdout;
      #stderr;
      get stdin() {
        return this.#stdin ??= new ReadStream(0);
      }
      get stdout() {
        return this.#stdout ??= new WriteStream(1);
      }
      get stderr() {
        return this.#stderr ??= new WriteStream(2);
      }
      // --- cwd ---
      #cwd = "/";
      chdir(cwd2) {
        this.#cwd = cwd2;
      }
      cwd() {
        return this.#cwd;
      }
      // --- dummy props and getters ---
      arch = "";
      platform = "";
      argv = [];
      argv0 = "";
      execArgv = [];
      execPath = "";
      title = "";
      pid = 200;
      ppid = 100;
      get version() {
        return `v${NODE_VERSION}`;
      }
      get versions() {
        return { node: NODE_VERSION };
      }
      get allowedNodeEnvironmentFlags() {
        return /* @__PURE__ */ new Set();
      }
      get sourceMapsEnabled() {
        return false;
      }
      get debugPort() {
        return 0;
      }
      get throwDeprecation() {
        return false;
      }
      get traceDeprecation() {
        return false;
      }
      get features() {
        return {};
      }
      get release() {
        return {};
      }
      get connected() {
        return false;
      }
      get config() {
        return {};
      }
      get moduleLoadList() {
        return [];
      }
      constrainedMemory() {
        return 0;
      }
      availableMemory() {
        return 0;
      }
      uptime() {
        return 0;
      }
      resourceUsage() {
        return {};
      }
      // --- noop methods ---
      ref() {
      }
      unref() {
      }
      // --- unimplemented methods ---
      umask() {
        throw createNotImplementedError("process.umask");
      }
      getBuiltinModule() {
        return void 0;
      }
      getActiveResourcesInfo() {
        throw createNotImplementedError("process.getActiveResourcesInfo");
      }
      exit() {
        throw createNotImplementedError("process.exit");
      }
      reallyExit() {
        throw createNotImplementedError("process.reallyExit");
      }
      kill() {
        throw createNotImplementedError("process.kill");
      }
      abort() {
        throw createNotImplementedError("process.abort");
      }
      dlopen() {
        throw createNotImplementedError("process.dlopen");
      }
      setSourceMapsEnabled() {
        throw createNotImplementedError("process.setSourceMapsEnabled");
      }
      loadEnvFile() {
        throw createNotImplementedError("process.loadEnvFile");
      }
      disconnect() {
        throw createNotImplementedError("process.disconnect");
      }
      cpuUsage() {
        throw createNotImplementedError("process.cpuUsage");
      }
      setUncaughtExceptionCaptureCallback() {
        throw createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
      }
      hasUncaughtExceptionCaptureCallback() {
        throw createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
      }
      initgroups() {
        throw createNotImplementedError("process.initgroups");
      }
      openStdin() {
        throw createNotImplementedError("process.openStdin");
      }
      assert() {
        throw createNotImplementedError("process.assert");
      }
      binding() {
        throw createNotImplementedError("process.binding");
      }
      // --- attached interfaces ---
      permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
      report = {
        directory: "",
        filename: "",
        signal: "SIGUSR2",
        compact: false,
        reportOnFatalError: false,
        reportOnSignal: false,
        reportOnUncaughtException: false,
        getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
        writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
      };
      finalization = {
        register: /* @__PURE__ */ notImplemented("process.finalization.register"),
        unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
        registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
      };
      memoryUsage = Object.assign(() => ({
        arrayBuffers: 0,
        rss: 0,
        external: 0,
        heapTotal: 0,
        heapUsed: 0
      }), { rss: /* @__PURE__ */ __name(() => 0, "rss") });
      // --- undefined props ---
      mainModule = void 0;
      domain = void 0;
      // optional
      send = void 0;
      exitCode = void 0;
      channel = void 0;
      getegid = void 0;
      geteuid = void 0;
      getgid = void 0;
      getgroups = void 0;
      getuid = void 0;
      setegid = void 0;
      seteuid = void 0;
      setgid = void 0;
      setgroups = void 0;
      setuid = void 0;
      // internals
      _events = void 0;
      _eventsCount = void 0;
      _exiting = void 0;
      _maxListeners = void 0;
      _debugEnd = void 0;
      _debugProcess = void 0;
      _fatalException = void 0;
      _getActiveHandles = void 0;
      _getActiveRequests = void 0;
      _kill = void 0;
      _preload_modules = void 0;
      _rawDebug = void 0;
      _startProfilerIdleNotifier = void 0;
      _stopProfilerIdleNotifier = void 0;
      _tickCallback = void 0;
      _disconnect = void 0;
      _handleQueue = void 0;
      _pendingMessage = void 0;
      _channel = void 0;
      _send = void 0;
      _linkedBinding = void 0;
    };
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs
var globalProcess, getBuiltinModule, workerdProcess, unenvProcess, exit, features, platform, _channel, _debugEnd, _debugProcess, _disconnect, _events, _eventsCount, _exiting, _fatalException, _getActiveHandles, _getActiveRequests, _handleQueue, _kill, _linkedBinding, _maxListeners, _pendingMessage, _preload_modules, _rawDebug, _send, _startProfilerIdleNotifier, _stopProfilerIdleNotifier, _tickCallback, abort, addListener, allowedNodeEnvironmentFlags, arch, argv, argv0, assert, availableMemory, binding, channel, chdir, config, connected, constrainedMemory, cpuUsage, cwd, debugPort, disconnect, dlopen, domain, emit, emitWarning, env, eventNames, execArgv, execPath, exitCode, finalization, getActiveResourcesInfo, getegid, geteuid, getgid, getgroups, getMaxListeners, getuid, hasUncaughtExceptionCaptureCallback, hrtime3, initgroups, kill, listenerCount, listeners, loadEnvFile, mainModule, memoryUsage, moduleLoadList, nextTick, off, on, once, openStdin, permission, pid, ppid, prependListener, prependOnceListener, rawListeners, reallyExit, ref, release, removeAllListeners, removeListener, report, resourceUsage, send, setegid, seteuid, setgid, setgroups, setMaxListeners, setSourceMapsEnabled, setuid, setUncaughtExceptionCaptureCallback, sourceMapsEnabled, stderr, stdin, stdout, throwDeprecation, title, traceDeprecation, umask, unref, uptime, version, versions, _process, process_default;
var init_process2 = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_hrtime();
    init_process();
    globalProcess = globalThis["process"];
    getBuiltinModule = globalProcess.getBuiltinModule;
    workerdProcess = getBuiltinModule("node:process");
    unenvProcess = new Process({
      env: globalProcess.env,
      hrtime,
      // `nextTick` is available from workerd process v1
      nextTick: workerdProcess.nextTick
    });
    ({ exit, features, platform } = workerdProcess);
    ({
      _channel,
      _debugEnd,
      _debugProcess,
      _disconnect,
      _events,
      _eventsCount,
      _exiting,
      _fatalException,
      _getActiveHandles,
      _getActiveRequests,
      _handleQueue,
      _kill,
      _linkedBinding,
      _maxListeners,
      _pendingMessage,
      _preload_modules,
      _rawDebug,
      _send,
      _startProfilerIdleNotifier,
      _stopProfilerIdleNotifier,
      _tickCallback,
      abort,
      addListener,
      allowedNodeEnvironmentFlags,
      arch,
      argv,
      argv0,
      assert,
      availableMemory,
      binding,
      channel,
      chdir,
      config,
      connected,
      constrainedMemory,
      cpuUsage,
      cwd,
      debugPort,
      disconnect,
      dlopen,
      domain,
      emit,
      emitWarning,
      env,
      eventNames,
      execArgv,
      execPath,
      exitCode,
      finalization,
      getActiveResourcesInfo,
      getegid,
      geteuid,
      getgid,
      getgroups,
      getMaxListeners,
      getuid,
      hasUncaughtExceptionCaptureCallback,
      hrtime: hrtime3,
      initgroups,
      kill,
      listenerCount,
      listeners,
      loadEnvFile,
      mainModule,
      memoryUsage,
      moduleLoadList,
      nextTick,
      off,
      on,
      once,
      openStdin,
      permission,
      pid,
      ppid,
      prependListener,
      prependOnceListener,
      rawListeners,
      reallyExit,
      ref,
      release,
      removeAllListeners,
      removeListener,
      report,
      resourceUsage,
      send,
      setegid,
      seteuid,
      setgid,
      setgroups,
      setMaxListeners,
      setSourceMapsEnabled,
      setuid,
      setUncaughtExceptionCaptureCallback,
      sourceMapsEnabled,
      stderr,
      stdin,
      stdout,
      throwDeprecation,
      title,
      traceDeprecation,
      umask,
      unref,
      uptime,
      version,
      versions
    } = unenvProcess);
    _process = {
      abort,
      addListener,
      allowedNodeEnvironmentFlags,
      hasUncaughtExceptionCaptureCallback,
      setUncaughtExceptionCaptureCallback,
      loadEnvFile,
      sourceMapsEnabled,
      arch,
      argv,
      argv0,
      chdir,
      config,
      connected,
      constrainedMemory,
      availableMemory,
      cpuUsage,
      cwd,
      debugPort,
      dlopen,
      disconnect,
      emit,
      emitWarning,
      env,
      eventNames,
      execArgv,
      execPath,
      exit,
      finalization,
      features,
      getBuiltinModule,
      getActiveResourcesInfo,
      getMaxListeners,
      hrtime: hrtime3,
      kill,
      listeners,
      listenerCount,
      memoryUsage,
      nextTick,
      on,
      off,
      once,
      pid,
      platform,
      ppid,
      prependListener,
      prependOnceListener,
      rawListeners,
      release,
      removeAllListeners,
      removeListener,
      report,
      resourceUsage,
      setMaxListeners,
      setSourceMapsEnabled,
      stderr,
      stdin,
      stdout,
      title,
      throwDeprecation,
      traceDeprecation,
      umask,
      uptime,
      version,
      versions,
      // @ts-expect-error old API
      domain,
      initgroups,
      moduleLoadList,
      reallyExit,
      openStdin,
      assert,
      binding,
      send,
      exitCode,
      channel,
      getegid,
      geteuid,
      getgid,
      getgroups,
      getuid,
      setegid,
      seteuid,
      setgid,
      setgroups,
      setuid,
      permission,
      mainModule,
      _events,
      _eventsCount,
      _exiting,
      _maxListeners,
      _debugEnd,
      _debugProcess,
      _fatalException,
      _getActiveHandles,
      _getActiveRequests,
      _kill,
      _preload_modules,
      _rawDebug,
      _startProfilerIdleNotifier,
      _stopProfilerIdleNotifier,
      _tickCallback,
      _disconnect,
      _handleQueue,
      _pendingMessage,
      _channel,
      _send,
      _linkedBinding
    };
    process_default = _process;
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-process
var init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-process"() {
    init_process2();
    globalThis.process = process_default;
  }
});

// wrangler-modules-watch:wrangler:modules-watch
var init_wrangler_modules_watch = __esm({
  "wrangler-modules-watch:wrangler:modules-watch"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
  }
});

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/modules-watch-stub.js
var init_modules_watch_stub = __esm({
  "../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/modules-watch-stub.js"() {
    init_wrangler_modules_watch();
  }
});

// worker/wsProxy.ts
function isWebSocketUpgrade(request) {
  return request.headers.get("Upgrade")?.toLowerCase() === "websocket";
}
function resolveRoomName(request, defaultRoom = "global") {
  try {
    const url = new URL(request.url);
    const raw = (url.searchParams.get("room") || request.headers.get("x-room-id") || defaultRoom).trim();
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    return clean || defaultRoom;
  } catch {
    return defaultRoom;
  }
}
function toHttpProxyUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (/^wss:\/\//i.test(trimmed)) return `https://${trimmed.slice(6)}`;
  if (/^ws:\/\//i.test(trimmed)) return `http://${trimmed.slice(5)}`;
  return trimmed;
}
function clampCloseCode(code) {
  const n = Number(code);
  if (Number.isInteger(n) && (n === 1e3 || n >= 3e3 && n <= 4999)) {
    return n;
  }
  return 1e3;
}
async function forwardToExternalWebSocket(request, targetUrlStr, extraHeaders) {
  const WebSocketPairCtor = globalThis.WebSocketPair;
  if (!WebSocketPairCtor) {
    return new Response("WebSocketPair not available in this runtime", { status: 501 });
  }
  const httpTarget = toHttpProxyUrl(targetUrlStr);
  const upHeaders = new Headers();
  upHeaders.set("Upgrade", "websocket");
  const reqProto = request.headers.get("Sec-WebSocket-Protocol");
  if (reqProto) {
    upHeaders.set("Sec-WebSocket-Protocol", reqProto);
  }
  const ua = request.headers.get("User-Agent");
  if (ua) {
    upHeaders.set("User-Agent", ua);
  }
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (v) upHeaders.set(k, v);
    }
  }
  let upstreamRes;
  try {
    upstreamRes = await fetch(httpTarget, { headers: upHeaders });
  } catch (err) {
    return new Response(`Upstream WebSocket fetch failed: ${err?.message || "error"}`, { status: 502 });
  }
  const upstreamWs = upstreamRes.webSocket;
  if (!upstreamWs) {
    return upstreamRes;
  }
  upstreamWs.accept();
  const pair = new WebSocketPairCtor();
  const [client, server] = [pair[0], pair[1]];
  server.accept();
  let closed = false;
  const closeBoth = /* @__PURE__ */ __name((code = 1e3, reason = "") => {
    if (closed) return;
    closed = true;
    const safeCode = clampCloseCode(code);
    const safeReason = String(reason || "").slice(0, 120);
    try {
      server.close(safeCode, safeReason);
    } catch {
    }
    try {
      upstreamWs.close(safeCode, safeReason);
    } catch {
    }
  }, "closeBoth");
  server.addEventListener("message", (event) => {
    try {
      upstreamWs.send(event.data);
    } catch {
      closeBoth(1011, "Upstream send failed");
    }
  });
  upstreamWs.addEventListener("message", (event) => {
    try {
      server.send(event.data);
    } catch {
      closeBoth(1011, "Client send failed");
    }
  });
  server.addEventListener("close", (event) => closeBoth(event?.code, event?.reason));
  server.addEventListener("error", () => closeBoth(1011, "Client socket error"));
  upstreamWs.addEventListener("close", (event) => closeBoth(event?.code, event?.reason));
  upstreamWs.addEventListener("error", () => closeBoth(1011, "Upstream socket error"));
  const responseHeaders = {};
  const acceptedProto = upstreamRes.headers.get("Sec-WebSocket-Protocol");
  if (acceptedProto) {
    responseHeaders["Sec-WebSocket-Protocol"] = acceptedProto;
  }
  return new Response(null, {
    status: 101,
    webSocket: client,
    headers: responseHeaders
  });
}
var init_wsProxy = __esm({
  "worker/wsProxy.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(isWebSocketUpgrade, "isWebSocketUpgrade");
    __name(resolveRoomName, "resolveRoomName");
    __name(toHttpProxyUrl, "toHttpProxyUrl");
    __name(clampCloseCode, "clampCloseCode");
    __name(forwardToExternalWebSocket, "forwardToExternalWebSocket");
  }
});

// functions/api/health.ts
var health_exports = {};
__export(health_exports, {
  onRequest: () => onRequest
});
async function onRequest() {
  return new Response(
    JSON.stringify({
      status: "ok",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      platform: "Cloudflare Pages Functions",
      service: "Frosted \u2014 Unblocked Arcade & Real-Time Mesh",
      timeoutPing: "100s Idle Timeout Heartbeat Active (25s cadence)"
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache"
      }
    }
  );
}
var init_health = __esm({
  "functions/api/health.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(onRequest, "onRequest");
  }
});

// functions/utils/firebaseAuthProxy.ts
var firebaseAuthProxy_exports = {};
__export(firebaseAuthProxy_exports, {
  proxyFirebaseAuthRequest: () => proxyFirebaseAuthRequest
});
async function proxyFirebaseAuthRequest(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "*",
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
      }
    });
  }
  try {
    const reqUrl = new URL(request.url);
    const upstreamUrl = new URL(reqUrl.pathname + reqUrl.search, FIREBASE_HOSTING_ORIGIN);
    const forwardHeaders = new Headers();
    request.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower === "host" || lower === "connection" || lower === "content-length" || lower === "accept-encoding" || lower === "cf-connecting-ip" || lower === "cf-ipcountry" || lower === "cf-ray" || lower === "cf-visitor" || lower === "cdn-loop") {
        return;
      }
      forwardHeaders.set(key, val);
    });
    forwardHeaders.set("Host", "analog-cathode-kfs6l.firebaseapp.com");
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const bodyBuf = hasBody ? await request.arrayBuffer() : void 0;
    const upstreamRes = await fetch(upstreamUrl.href, {
      method: request.method,
      headers: forwardHeaders,
      body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : void 0,
      redirect: "manual"
    });
    const outHeaders = new Headers();
    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower === "content-encoding" || lower === "content-length" || lower === "transfer-encoding" || lower === "connection" || lower === "cross-origin-opener-policy") {
        return;
      }
      outHeaders.set(key, val);
    });
    outHeaders.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    outHeaders.set("Access-Control-Allow-Origin", "*");
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: outHeaders
    });
  } catch (err) {
    return new Response(err?.message || "Firebase auth proxy failed", {
      status: 502,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
      }
    });
  }
}
var FIREBASE_HOSTING_ORIGIN;
var init_firebaseAuthProxy = __esm({
  "functions/utils/firebaseAuthProxy.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    FIREBASE_HOSTING_ORIGIN = "https://analog-cathode-kfs6l.firebaseapp.com";
    __name(proxyFirebaseAuthRequest, "proxyFirebaseAuthRequest");
  }
});

// functions/utils/edgeCache.ts
async function withCloudflareEdgeCache(request, compute, ttlSeconds = 86400) {
  if (request.method !== "GET") {
    return compute();
  }
  let cache = null;
  let cacheKey = null;
  try {
    const cfCaches = globalThis.caches;
    if (cfCaches && cfCaches.default) {
      cache = cfCaches.default;
      cacheKey = new Request(request.url, { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }
  } catch {
    cache = null;
  }
  const response = await compute();
  if (cache && cacheKey && response.ok && response.status === 200) {
    try {
      const headers = new Headers(response.headers);
      if (!headers.has("Cache-Control")) {
        headers.set("Cache-Control", `public, max-age=${ttlSeconds}`);
      }
      const cacheable = new Response(response.clone().body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
      void cache.put(cacheKey, cacheable).catch(() => {
      });
    } catch {
    }
  }
  return response;
}
var init_edgeCache = __esm({
  "functions/utils/edgeCache.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(withCloudflareEdgeCache, "withCloudflareEdgeCache");
  }
});

// functions/api/raw/[filename].ts
var filename_exports = {};
__export(filename_exports, {
  onRequest: () => onRequest2
});
async function fetchRawGameHtml(filename) {
  if (!filename) {
    return new Response("Invalid game filename", { status: 400 });
  }
  if (!filename.endsWith(".html")) {
    filename = `${filename}.html`;
  }
  const rawgithackUrl = `https://raw.githack.com/freebuisness/html/main/${filename}`;
  const githubRawUrl = `https://raw.githubusercontent.com/freebuisness/html/main/${filename}`;
  try {
    let response = await fetch(rawgithackUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
      }
    });
    if (!response.ok) {
      response = await fetch(githubRawUrl);
    }
    if (!response.ok) {
      return new Response(`Failed to fetch game package: ${response.statusText}`, {
        status: response.status
      });
    }
    let html = await response.text();
    const desktopSpoof = `<script>(function(){try{
var u='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
Object.defineProperty(navigator,'userAgent',{get:function(){return u},configurable:true});
Object.defineProperty(navigator,'platform',{get:function(){return'Win32'},configurable:true});
Object.defineProperty(navigator,'vendor',{get:function(){return'Google Inc.'},configurable:true});
if(navigator.userAgentData){Object.defineProperty(navigator,'userAgentData',{get:function(){return{brands:[{brand:'Chromium',version:'124'},{brand:'Google Chrome',version:'124'}],mobile:false,platform:'Windows',getHighEntropyValues:function(){return Promise.resolve({architecture:'x86',bitness:'64',mobile:false,platform:'Windows'})}}},configurable:true});}

var s=document.createElement('style');
s.textContent='canvas,#canvas,body{image-rendering:pixelated;image-rendering:-webkit-optimize-contrast;image-rendering:crisp-edges;transform:translate3d(0,0,0);backface-visibility:hidden;}';
(document.head||document.documentElement).appendChild(s);

// High-Performance WebGL/Canvas context override for Chromebook GPUs
var origGetContext=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,attrs){
  attrs=attrs||{};
  if(type==='webgl'||type==='webgl2'||type==='experimental-webgl'){
    attrs.powerPreference='high-performance';
    attrs.desynchronized=true;
    attrs.antialias=false;
    attrs.preserveDrawingBuffer=false;
  }else if(type==='2d'){
    attrs.desynchronized=true;
  }
  return origGetContext.call(this,type,attrs);
};

var trackedAudio=[];
var OrigAudioCtx=window.AudioContext||window.webkitAudioContext;
if(OrigAudioCtx){
  var PatchedAudio=function(){
    var ctx=new OrigAudioCtx();
    trackedAudio.push(ctx);
    return ctx;
  };
  PatchedAudio.prototype=OrigAudioCtx.prototype;
  window.AudioContext=PatchedAudio;
  if(window.webkitAudioContext) window.webkitAudioContext=PatchedAudio;
}

function wakeGameEngine(){
  try{
    trackedAudio.forEach(function(ctx){
      if(ctx&&ctx.state==='suspended'){ctx.resume().catch(function(){});}
    });
    // Unpause GameMaker HTML5 (Undertale / Undertale Yellow)
    if(typeof window.g_isWindowBlurred!=='undefined') window.g_isWindowBlurred=false;
    if(typeof window.g_WindowHasFocus!=='undefined') window.g_WindowHasFocus=true;
    if(window.g_pGMEntityManager){
      if(typeof window.g_pGMEntityManager.Resume==='function') try{window.g_pGMEntityManager.Resume();}catch(e){}
      if(typeof window.g_pGMEntityManager.UnPause==='function') try{window.g_pGMEntityManager.UnPause();}catch(e){}
    }
    window.focus();
    var c=document.querySelector('canvas')||document.getElementById('canvas');
    if(c){
      if(c.focus) c.focus();
      c.dispatchEvent(new Event('focus'));
    }
    window.dispatchEvent(new Event('focus'));
  }catch(e){}
}

window.addEventListener('focus',wakeGameEngine,true);
window.addEventListener('click',wakeGameEngine,true);
window.addEventListener('pointerdown',wakeGameEngine,true);
window.addEventListener('mousedown',wakeGameEngine,true);
window.addEventListener('keydown',wakeGameEngine,true);
window.addEventListener('touchstart',wakeGameEngine,true);
document.addEventListener('visibilitychange',function(){if(!document.hidden)wakeGameEngine();});

// Watchdog to immediately revive audio and game loop after inactive tab backgrounding
setInterval(function(){
  if(!document.hidden){
    try{
      trackedAudio.forEach(function(ctx){
        if(ctx&&ctx.state==='suspended'){ctx.resume().catch(function(){});}
      });
      if(typeof window.g_isWindowBlurred!=='undefined'&&window.g_isWindowBlurred) window.g_isWindowBlurred=false;
      if(typeof window.g_WindowHasFocus!=='undefined'&&!window.g_WindowHasFocus) window.g_WindowHasFocus=true;
    }catch(e){}
  }
},1000);

var pendingSaveBatch={};
var saveFlushTimer=null;
function sendPendingSaves(){
  if(Object.keys(pendingSaveBatch).length===0)return;
  try{
    window.parent.postMessage({type:'FROSTED_SAVE_BATCH',data:pendingSaveBatch},'*');
    pendingSaveBatch={};
  }catch(e){}
}

var origSetItem=localStorage.setItem;
localStorage.setItem=function(k,v){
  try{
    origSetItem.apply(this,arguments);
    pendingSaveBatch[k]=String(v);
    if(!saveFlushTimer){
      saveFlushTimer=setTimeout(function(){
        saveFlushTimer=null;
        sendPendingSaves();
      },1000);
    }
  }catch(e){
    origSetItem.apply(this,arguments);
  }
};

window.addEventListener('beforeunload',sendPendingSaves);
window.addEventListener('pagehide',sendPendingSaves);

window.addEventListener('message',function(e){
  if(!e.data)return;
  if(e.data.type==='FROSTED_RESTORE_SAVES'&&e.data.saves){
    Object.keys(e.data.saves).forEach(function(k){try{origSetItem.call(localStorage,k,e.data.saves[k]);}catch(err){}});
    wakeGameEngine();
  }
  if(e.data.type==='RESUME_GAME'||e.data.type==='WAKE_GAME'){
    wakeGameEngine();
  }
});
}catch(e){}})();<\/script>`;
    if (html.includes("<head>")) {
      html = html.replace("<head>", `<head>${desktopSpoof}`);
    } else if (html.includes("<html>")) {
      html = html.replace("<html>", `<html><head>${desktopSpoof}</head>`);
    } else {
      html = `${desktopSpoof}${html}`;
    }
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "X-Frame-Options": "ALLOWALL",
        "Cache-Control": "public, max-age=2592000, immutable"
      }
    });
  } catch (error) {
    return new Response(`Error streaming game: ${error?.message || error}`, { status: 500 });
  }
}
async function onRequest2(context) {
  const filename = context.params.filename;
  if (!context.request) {
    return fetchRawGameHtml(filename);
  }
  return withCloudflareEdgeCache(context.request, () => fetchRawGameHtml(filename), 2592e3);
}
var init_filename = __esm({
  "functions/api/raw/[filename].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    __name(fetchRawGameHtml, "fetchRawGameHtml");
    __name(onRequest2, "onRequest");
  }
});

// functions/api/ugs/[[path]].ts
var path_exports = {};
__export(path_exports, {
  onRequest: () => onRequest3
});
function injectScaffoldingProtection(html, scriptProxyUrl) {
  const hasScaffoldingRef = html.includes("scaffolding") || html.includes("Scaffolding") || html.includes("getProjectData");
  const hasTurboWarpRef = html.includes("TurboWarp") || html.includes("turbowarp");
  const hasScriptJsRef = html.includes("script.js");
  if (!hasScaffoldingRef && !hasTurboWarpRef && !hasScriptJsRef) {
    return html;
  }
  const protectionScript = `<script>(function(){if(typeof window.Scaffolding!=='undefined'&&!window.Scaffolding._isPlaceholder)return;function ScaffoldingPlaceholder(){var self=this;this._isPlaceholder=true;this.width=480;this.height=360;this.setup=function(){return self};this.appendTo=function(){return self};this.vm={setTurboMode:function(){},setInterpolation:function(){},setFramerate:function(){},setRuntimeOptions:function(){},setCompilerOptions:function(){},renderer:{setMaxTextureDimension:function(){},setUseHighQualityRender:function(){}},runtime:{setEnforcePrivacy:function(){},audioEngine:{},v2BitmapAdapter:{},ioDevices:{video:{provider:{}}}},extensionManager:{loadExtensionURL:function(){}}};this.addCloudProvider=function(){};this.setUsername=function(){};this.setAccentColor=function(){};this.setExtensionSecurityManager=function(){};this.start=function(){};this.loadProject=function(){return Promise.resolve()};this.storage={onprogress:null,addWebStore:function(){},AssetType:{ImageVector:1,ImageBitmap:2,Sound:3,Font:4}};return this}window.Scaffolding={Scaffolding:ScaffoldingPlaceholder,Cloud:{WebSocketProvider:function(){}},_isPlaceholder:true};if(!window.scaffolding){window.scaffolding=new ScaffoldingPlaceholder()}})();<\/script>`;
  const runtimeScript = `<script src="${scriptProxyUrl}"><\/script>`;
  let updated = html.replace(
    /<script\s+src=["'](?:script|scaffolding|scaffolding-full|scaffolding-min)\.js["']\s*><\/script>/gi,
    runtimeScript
  );
  const injection = `
${protectionScript}
${runtimeScript}
`;
  const firstScriptIdx = updated.indexOf("<script");
  if (firstScriptIdx >= 0 && firstScriptIdx < 500) {
    updated = updated.slice(0, firstScriptIdx) + injection + updated.slice(firstScriptIdx);
  } else if (updated.includes("<head>")) {
    updated = updated.replace("<head>", `<head>${injection}`);
  } else if (updated.includes("<HEAD>")) {
    updated = updated.replace("<HEAD>", `<HEAD>${injection}`);
  } else if (updated.includes("<html>")) {
    updated = updated.replace("<html>", `<html><head>${injection}</head>`);
  } else {
    updated = `${injection}
${updated}`;
  }
  return updated;
}
async function fetchUgsAsset(context) {
  const rawPath = context.params?.path;
  const ugsPath = Array.isArray(rawPath) ? rawPath.join("/") : String(rawPath || "");
  if (!ugsPath) {
    return new Response("Invalid UGS game path", { status: 400 });
  }
  const cleanPath = ugsPath.startsWith("/") ? ugsPath : `/${ugsPath}`;
  const fullPath = cleanPath.startsWith("/ugs/") ? cleanPath : `/ugs${cleanPath}`;
  const primaryUrl = `https://cdn.jsdelivr.net/gh/gmshelf/ugs@main${fullPath}`;
  const fallbackUrl = `https://raw.githubusercontent.com/gmshelf/ugs@main${fullPath}`;
  try {
    let response = await fetch(primaryUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6e3)
    });
    if (!response.ok) {
      response = await fetch(fallbackUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(6e3)
      });
    }
    if (!response.ok) {
      const lower = fullPath.toLowerCase();
      if (lower.endsWith("script.js") || lower.endsWith("scaffolding.js") || lower.endsWith("scaffolding-full.js") || lower.endsWith("scaffolding-min.js")) {
        const scaffoldRes = await fetch(TURBOWARP_SCAFFOLDING_URL, {
          headers: { "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(6e3)
        }).catch(() => null);
        const body = scaffoldRes && scaffoldRes.ok ? await scaffoldRes.text() : "/* TurboWarp Scaffolding Fallback */";
        return new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=604800, immutable"
          }
        });
      }
      return new Response("UGS game file not found", { status: response.status });
    }
    const isHtml = fullPath.endsWith(".html") || fullPath.endsWith(".htm") || !fullPath.includes(".");
    if (isHtml) {
      const rawText = await response.text();
      let processedHtml = injectScaffoldingProtection(rawText, "/api/ugs/script.js");
      const baseTag = `<base href="https://cdn.jsdelivr.net/gh/gmshelf/ugs@main/ugs/">`;
      if (processedHtml.includes("<head>")) {
        processedHtml = processedHtml.replace("<head>", `<head>${baseTag}`);
      } else if (processedHtml.includes("<HEAD>")) {
        processedHtml = processedHtml.replace("<HEAD>", `<HEAD>${baseTag}`);
      } else if (processedHtml.includes("<html>")) {
        processedHtml = processedHtml.replace("<html>", `<html><head>${baseTag}</head>`);
      } else {
        processedHtml = `${baseTag}${processedHtml}`;
      }
      return new Response(processedHtml, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "X-Frame-Options": "ALLOWALL",
          "Cache-Control": "public, max-age=86400"
        }
      });
    }
    return new Response(response.body, {
      status: 200,
      headers: {
        "Content-Type": response.headers.get("content-type") || "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
        "X-Frame-Options": "ALLOWALL",
        "Cache-Control": "public, max-age=86400"
      }
    });
  } catch {
    return new Response("Error proxying UGS game file", { status: 500 });
  }
}
async function onRequest3(context) {
  if (!context.request) {
    return fetchUgsAsset(context);
  }
  return withCloudflareEdgeCache(context.request, () => fetchUgsAsset(context), 86400);
}
var USER_AGENT, TURBOWARP_SCAFFOLDING_URL;
var init_path = __esm({
  "functions/api/ugs/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    TURBOWARP_SCAFFOLDING_URL = "https://cdn.jsdelivr.net/npm/@turbowarp/packager@3.14.0/dist/scaffolding/scaffolding-min.js";
    __name(injectScaffoldingProtection, "injectScaffoldingProtection");
    __name(fetchUgsAsset, "fetchUgsAsset");
    __name(onRequest3, "onRequest");
  }
});

// functions/api/ckv/[[path]].ts
var path_exports2 = {};
__export(path_exports2, {
  onRequest: () => onRequest4
});
async function fetchCkvAsset(context) {
  const rawPath = context.params?.path;
  const ckvPath = Array.isArray(rawPath) ? rawPath.join("/") : String(rawPath || "");
  if (!ckvPath) {
    return new Response("Invalid CKV game path", { status: 400 });
  }
  const cleanPath = ckvPath.startsWith("/") ? ckvPath : `/${ckvPath}`;
  const fullPath = cleanPath.startsWith("/ckv/") ? cleanPath.replace(/^\/ckv\//, "/") : cleanPath;
  const primaryUrl = `https://wanocapy.github.io/ChickenKingsVault${fullPath}`;
  const fallbackUrl = `https://raw.githubusercontent.com/WanoCapy/ChickenKingsVault/main${fullPath}`;
  try {
    let response = await fetch(primaryUrl, {
      headers: { "User-Agent": USER_AGENT2 },
      signal: AbortSignal.timeout(8e3)
    });
    if (!response.ok) {
      response = await fetch(fallbackUrl, {
        headers: { "User-Agent": USER_AGENT2 },
        signal: AbortSignal.timeout(8e3)
      });
    }
    if (!response.ok) {
      return new Response("CKV game file not found", { status: response.status });
    }
    const isHtml = fullPath.endsWith(".html") || fullPath.endsWith(".htm") || !fullPath.includes(".");
    if (isHtml) {
      const rawText = await response.text();
      return new Response(rawText, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "X-Frame-Options": "ALLOWALL",
          "Cache-Control": "public, max-age=86400"
        }
      });
    }
    return new Response(response.body, {
      status: 200,
      headers: {
        "Content-Type": response.headers.get("content-type") || "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
        "X-Frame-Options": "ALLOWALL",
        "Cache-Control": "public, max-age=86400"
      }
    });
  } catch {
    return new Response("Error proxying CKV game file", { status: 500 });
  }
}
async function onRequest4(context) {
  if (!context.request) {
    return fetchCkvAsset(context);
  }
  return withCloudflareEdgeCache(context.request, () => fetchCkvAsset(context), 86400);
}
var USER_AGENT2;
var init_path2 = __esm({
  "functions/api/ckv/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    USER_AGENT2 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    __name(fetchCkvAsset, "fetchCkvAsset");
    __name(onRequest4, "onRequest");
  }
});

// functions/api/cover/[[path]].ts
var path_exports3 = {};
__export(path_exports3, {
  onRequest: () => onRequest5
});
async function onRequest5(context) {
  const rawPath = context.params?.path;
  const coverPath = Array.isArray(rawPath) ? rawPath.join("/") : String(rawPath || "");
  if (!coverPath) {
    return new Response("Invalid cover path", { status: 400 });
  }
  return withCloudflareEdgeCache(
    context.request,
    async () => {
      const urls = [
        `https://raw.githubusercontent.com/gn-math/covers/main/${coverPath}`,
        `https://raw.githack.com/gn-math/covers/main/${coverPath}`
      ];
      for (const targetUrl of urls) {
        try {
          const upstream = await fetch(targetUrl, {
            headers: {
              "User-Agent": USER_AGENT3,
              Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
            },
            signal: AbortSignal.timeout(5e3)
          });
          if (upstream.ok) {
            return new Response(upstream.body, {
              status: 200,
              headers: {
                "Content-Type": upstream.headers.get("content-type") || "image/png",
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "public, max-age=604800, immutable"
              }
            });
          }
        } catch {
        }
      }
      return new Response("Cover image not found", { status: 404 });
    },
    604800
  );
}
var USER_AGENT3;
var init_path3 = __esm({
  "functions/api/cover/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    USER_AGENT3 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    __name(onRequest5, "onRequest");
  }
});

// functions/api/upload.ts
var upload_exports = {};
__export(upload_exports, {
  onRequest: () => onRequest6
});
async function putCacheEntry(keyUrl, body, contentType) {
  try {
    const cache = caches?.default;
    if (cache) {
      await cache.put(
        keyUrl,
        new Response(body, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=31536000"
          }
        })
      );
    }
  } catch {
  }
}
async function getCacheEntry(keyUrl) {
  try {
    const cache = caches?.default;
    if (cache) {
      const hit = await cache.match(keyUrl);
      if (hit) return hit;
    }
  } catch {
  }
  return void 0;
}
async function onRequest6(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const url = new URL(request.url);
  const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/upload\/?/, "");
  const uploadIdParam = decodeURIComponent(rawPath.split("/")[0] || "").trim();
  if (request.method === "GET" || request.method === "HEAD") {
    if (!uploadIdParam) {
      return new Response(JSON.stringify({ error: "Missing upload id" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
      });
    }
    const memEntry = memoryFallbackStore.get(uploadIdParam);
    let manifest = memEntry?.manifest || null;
    if (!manifest) {
      const metaRes = await getCacheEntry(`https://edge-uploads.internal/meta/${encodeURIComponent(uploadIdParam)}`);
      if (metaRes) {
        manifest = await metaRes.json().catch(() => null);
      }
    }
    if (!manifest) {
      return new Response("Upload not found", { status: 404, headers: CORS_HEADERS });
    }
    const safeDownloadName = manifest.filename.replace(/["\r\n]/g, "_");
    const outHeaders = {
      ...CORS_HEADERS,
      "Content-Type": manifest.mimeType || "application/octet-stream",
      "Content-Length": String(manifest.size),
      "Content-Disposition": `inline; filename="${safeDownloadName}"`,
      "Cache-Control": "public, max-age=86400"
    };
    if (request.method === "HEAD") {
      return new Response(null, { status: 200, headers: outHeaders });
    }
    const { readable, writable } = new TransformStream();
    void (async () => {
      const writer = writable.getWriter();
      try {
        for (let i = 0; i < manifest.totalChunks; i++) {
          if (memEntry?.chunks[i]) {
            await writer.write(memEntry.chunks[i]);
            continue;
          }
          const chunkRes = await getCacheEntry(
            `https://edge-uploads.internal/chunk/${encodeURIComponent(uploadIdParam)}/${i}`
          );
          if (chunkRes?.body) {
            const reader = chunkRes.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) await writer.write(value);
            }
          }
        }
      } catch {
      } finally {
        writer.close().catch(() => {
        });
      }
    })();
    return new Response(readable, { status: 200, headers: outHeaders });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
    });
  }
  try {
    const ct = (request.headers.get("content-type") || "").toLowerCase();
    let filename = String(request.headers.get("x-filename") || url.searchParams.get("filename") || "upload.bin");
    try {
      filename = decodeURIComponent(filename);
    } catch {
    }
    let mimeType = String(
      request.headers.get("x-mime-type") || url.searchParams.get("mimeType") || "application/octet-stream"
    );
    if (ct.includes("application/json")) {
      const body = await request.json().catch(() => ({}));
      filename = String(body?.filename || filename);
      mimeType = String(body?.mimeType || mimeType);
      const cleanBase64 = String(body?.base64Data || "").replace(/^data:[^;]+;base64,/, "");
      const binStr = atob(cleanBase64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const id2 = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const manifest2 = { id: id2, filename, mimeType, totalChunks: 1, size: bytes.byteLength };
      await putCacheEntry(`https://edge-uploads.internal/chunk/${id2}/0`, bytes, "application/octet-stream");
      await putCacheEntry(`https://edge-uploads.internal/meta/${id2}`, JSON.stringify(manifest2), "application/json");
      if (bytes.byteLength <= 16 * 1024 * 1024) {
        memoryFallbackStore.set(id2, { manifest: manifest2, chunks: [bytes] });
      }
      return new Response(
        JSON.stringify({ success: true, url: `/api/upload/${id2}`, filename, size: bytes.byteLength, mimeType }),
        { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    const rawUploadId = String(request.headers.get("x-upload-id") || url.searchParams.get("uploadId") || "").replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );
    const chunkIndex = Number(request.headers.get("x-chunk-index") ?? url.searchParams.get("chunkIndex") ?? -1);
    const totalChunks = Number(request.headers.get("x-total-chunks") ?? url.searchParams.get("totalChunks") ?? -1);
    const declaredTotalSize = Number(request.headers.get("x-total-size") ?? url.searchParams.get("totalSize") ?? 0);
    const chunkBytes = new Uint8Array(await request.arrayBuffer());
    if (rawUploadId && chunkIndex >= 0 && totalChunks >= 1) {
      await putCacheEntry(
        `https://edge-uploads.internal/chunk/${encodeURIComponent(rawUploadId)}/${chunkIndex}`,
        chunkBytes,
        "application/octet-stream"
      );
      if (chunkIndex < totalChunks - 1) {
        return new Response(
          JSON.stringify({
            success: true,
            partial: true,
            chunkIndex,
            totalChunks,
            chunkBytes: chunkBytes.byteLength
          }),
          { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
        );
      }
      const manifest2 = {
        id: rawUploadId,
        filename,
        mimeType,
        totalChunks,
        size: declaredTotalSize || chunkBytes.byteLength * totalChunks
      };
      await putCacheEntry(
        `https://edge-uploads.internal/meta/${encodeURIComponent(rawUploadId)}`,
        JSON.stringify(manifest2),
        "application/json"
      );
      return new Response(
        JSON.stringify({
          success: true,
          url: `/api/upload/${rawUploadId}`,
          filename,
          size: manifest2.size,
          mimeType
        }),
        { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    const id = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const manifest = { id, filename, mimeType, totalChunks: 1, size: chunkBytes.byteLength };
    await putCacheEntry(`https://edge-uploads.internal/chunk/${id}/0`, chunkBytes, "application/octet-stream");
    await putCacheEntry(`https://edge-uploads.internal/meta/${id}`, JSON.stringify(manifest), "application/json");
    if (chunkBytes.byteLength <= 16 * 1024 * 1024) {
      memoryFallbackStore.set(id, { manifest, chunks: [chunkBytes] });
    }
    return new Response(
      JSON.stringify({
        success: true,
        url: `/api/upload/${id}`,
        filename,
        size: chunkBytes.byteLength,
        mimeType
      }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Upload failed" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
    });
  }
}
var CORS_HEADERS, memoryFallbackStore;
var init_upload = __esm({
  "functions/api/upload.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    CORS_HEADERS = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
      "Access-Control-Allow-Headers": "*"
    };
    memoryFallbackStore = /* @__PURE__ */ new Map();
    __name(putCacheEntry, "putCacheEntry");
    __name(getCacheEntry, "getCacheEntry");
    __name(onRequest6, "onRequest");
  }
});

// functions/api/proxy-stream.ts
var proxy_stream_exports = {};
__export(proxy_stream_exports, {
  onRequest: () => onRequest7
});
function fallbackUrlsFor(targetUrl) {
  const lower = targetUrl.toLowerCase();
  if (targetUrl.includes("tooneast") || lower.includes("cartoon")) return CARTOON_FALLBACKS;
  if (lower.includes("adult") || targetUrl.includes("aswest")) return [ADULT_SWIM_FALLBACK];
  return [];
}
function buildUpstreamHeaders(targetUrl, range, referer) {
  const headers = { "User-Agent": USER_AGENT4, Accept: "*/*" };
  if (range) headers.Range = range;
  if (referer) {
    headers.Referer = referer;
    try {
      headers.Origin = new URL(referer).origin;
    } catch {
      headers.Origin = referer;
    }
  }
  if (targetUrl.includes("pluto.tv")) {
    headers["plutotv-device-dnt"] = "1";
    headers["plutotv-device-model"] = "web";
  }
  return headers;
}
async function fetchUpstream(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEADER_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, redirect: "follow", signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
function proxied(absoluteUrl, refSuffix) {
  return `/api/proxy-stream?url=${encodeURIComponent(absoluteUrl)}${refSuffix}`;
}
function rewritePlaylist(text, baseUrl, refSuffix) {
  return text.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith("#EXT-X-MEDIA:") && trimmed.includes("TYPE=AUDIO")) {
      line = line.replace("DEFAULT=NO", "DEFAULT=YES").replace("AUTOSELECT=NO", "AUTOSELECT=YES");
    }
    if (trimmed.startsWith("#")) {
      return line.replace(/URI="([^"]+)"/g, (_, uriValue) => {
        try {
          return `URI="${proxied(new URL(uriValue, baseUrl).href, refSuffix)}"`;
        } catch {
          return `URI="${uriValue}"`;
        }
      });
    }
    try {
      return proxied(new URL(trimmed, baseUrl).href, refSuffix);
    } catch {
      return trimmed;
    }
  }).join("\n");
}
async function onRequest7(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: CORS_HEADERS2 });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS2 });
  }
  const params = new URL(request.url).searchParams;
  const targetUrl = (params.get("url") || "").trim();
  if (!targetUrl) {
    return new Response("Missing target URL", { status: 400, headers: CORS_HEADERS2 });
  }
  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
  } catch {
    return new Response("Invalid target URL", { status: 400, headers: CORS_HEADERS2 });
  }
  if (parsedTarget.protocol !== "http:" && parsedTarget.protocol !== "https:") {
    return new Response("Unsupported protocol", { status: 400, headers: CORS_HEADERS2 });
  }
  const explicitReferer = (params.get("referer") || "").trim();
  const refSuffix = explicitReferer ? `&referer=${encodeURIComponent(explicitReferer)}` : "";
  const range = request.headers.get("range");
  let upstream = null;
  try {
    upstream = await fetchUpstream(targetUrl, buildUpstreamHeaders(targetUrl, range, explicitReferer));
  } catch {
    upstream = null;
  }
  if (!upstream || !upstream.ok) {
    for (const fallback of fallbackUrlsFor(targetUrl)) {
      try {
        const candidate = await fetchUpstream(fallback, buildUpstreamHeaders(fallback, range, ""));
        if (candidate.ok) {
          upstream = candidate;
          break;
        }
      } catch {
      }
    }
  }
  if (!upstream) {
    return new Response("Upstream stream fetch failed", { status: 502, headers: CORS_HEADERS2 });
  }
  if (!upstream.ok) {
    return new Response(`Upstream returned status ${upstream.status}`, { status: upstream.status, headers: CORS_HEADERS2 });
  }
  const effectiveUrl = upstream.url || targetUrl;
  const lowerUrl = effectiveUrl.toLowerCase().split("?")[0];
  const rawContentType = (upstream.headers.get("content-type") || "").toLowerCase();
  const isMediaOrKey = /\.(ts|m4s|mp4|m4v|m4a|cmfv|cmfa|aac|mp3|key|bin)$/.test(lowerUrl) || lowerUrl.includes("keyaes");
  const isSubtitle = lowerUrl.endsWith(".vtt") || lowerUrl.endsWith(".webvtt") || lowerUrl.endsWith(".ttml") || rawContentType.includes("text/vtt");
  const isPlaylist = !isMediaOrKey && !isSubtitle && (lowerUrl.endsWith(".m3u8") || lowerUrl.endsWith(".m3u") || lowerUrl.includes("playlist") || lowerUrl.includes("master") || rawContentType.includes("mpegurl") || rawContentType.includes("m3u"));
  if (isPlaylist) {
    const text = await upstream.text();
    if (text.includes("#EXTM3U") || text.includes("#EXTINF") || text.includes("#EXT-X-")) {
      return new Response(request.method === "HEAD" ? null : rewritePlaylist(text, effectiveUrl, refSuffix), {
        status: 200,
        headers: {
          ...CORS_HEADERS2,
          "Content-Type": "application/vnd.apple.mpegurl",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    return new Response(request.method === "HEAD" ? null : text, {
      status: 200,
      headers: { ...CORS_HEADERS2, "Content-Type": rawContentType || "text/plain; charset=utf-8" }
    });
  }
  if (lowerUrl.endsWith(".key") || lowerUrl.includes("keyaes")) {
    return new Response(request.method === "HEAD" ? null : await upstream.arrayBuffer(), {
      status: 200,
      headers: { ...CORS_HEADERS2, "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=300" }
    });
  }
  const headers = { ...CORS_HEADERS2 };
  const contentRange = upstream.headers.get("content-range");
  const contentLength = upstream.headers.get("content-length");
  const contentEncoding = upstream.headers.get("content-encoding");
  const acceptRanges = upstream.headers.get("accept-ranges");
  if (contentRange) headers["Content-Range"] = contentRange;
  if (contentLength && !contentEncoding) headers["Content-Length"] = contentLength;
  if (acceptRanges) headers["Accept-Ranges"] = acceptRanges;
  if (lowerUrl.endsWith(".ts")) {
    headers["Content-Type"] = "video/mp2t";
    headers["Cache-Control"] = "public, max-age=300";
  } else if (lowerUrl.endsWith(".m4s") || lowerUrl.endsWith(".cmfv") || lowerUrl.endsWith(".cmfa")) {
    headers["Content-Type"] = "video/iso.segment";
    headers["Cache-Control"] = "public, max-age=300";
  } else if (isSubtitle) {
    headers["Content-Type"] = "text/vtt; charset=utf-8";
    headers["Cache-Control"] = "public, max-age=120";
  } else {
    headers["Content-Type"] = rawContentType || "application/octet-stream";
  }
  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers
  });
}
var CORS_HEADERS2, USER_AGENT4, HEADER_TIMEOUT_MS, CARTOON_FALLBACKS, ADULT_SWIM_FALLBACK;
var init_proxy_stream = __esm({
  "functions/api/proxy-stream.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    CORS_HEADERS2 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges"
    };
    USER_AGENT4 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    HEADER_TIMEOUT_MS = 12e3;
    CARTOON_FALLBACKS = [
      "https://cdn4.skygo.mn/live/disk1/Cartoon_Network/HLSv3-FTA/Cartoon_Network.m3u8",
      "https://turnerlive.warnermediacdn.com/hls/live/2023160/tooneast/noslate/VIDEO_3_1928000.m3u8"
    ];
    ADULT_SWIM_FALLBACK = "https://turnerlive.warnermediacdn.com/hls/live/2023185/aswest/noslate/VIDEO_1_5128000.m3u8";
    __name(fallbackUrlsFor, "fallbackUrlsFor");
    __name(buildUpstreamHeaders, "buildUpstreamHeaders");
    __name(fetchUpstream, "fetchUpstream");
    __name(proxied, "proxied");
    __name(rewritePlaylist, "rewritePlaylist");
    __name(onRequest7, "onRequest");
  }
});

// functions/api/proxy-image.ts
var proxy_image_exports = {};
__export(proxy_image_exports, {
  onRequest: () => onRequest8
});
async function onRequest8(context) {
  const imageUrl = (new URL(context.request.url).searchParams.get("url") || "").trim();
  if (!imageUrl) {
    return new Response("Missing url parameter", { status: 400 });
  }
  let parsed;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return new Response("Invalid url parameter", { status: 400 });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return new Response("Unsupported protocol", { status: 400 });
  }
  return withCloudflareEdgeCache(
    context.request,
    async () => {
      try {
        const upstream = await fetch(parsed.href, {
          headers: {
            "User-Agent": USER_AGENT5,
            Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
          },
          redirect: "follow",
          signal: AbortSignal.timeout(8e3)
        });
        if (!upstream.ok) {
          return new Response("Failed to fetch image", { status: 404 });
        }
        return new Response(upstream.body, {
          status: 200,
          headers: {
            "Content-Type": upstream.headers.get("content-type") || "image/png",
            "Access-Control-Allow-Origin": "*",
            "Cross-Origin-Resource-Policy": "cross-origin",
            "Cache-Control": "public, max-age=86400"
          }
        });
      } catch {
        return new Response("Failed to fetch image", { status: 404 });
      }
    },
    86400
  );
}
var USER_AGENT5;
var init_proxy_image = __esm({
  "functions/api/proxy-image.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    USER_AGENT5 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    __name(onRequest8, "onRequest");
  }
});

// src/server/x8rrExtractors.ts
function isEnglishLanguageTag(lang) {
  if (!lang || !lang.trim()) return true;
  const clean = lang.trim().toLowerCase();
  if (NON_ENGLISH_NAME_REGEX.test(clean)) return false;
  if (/^(en|eng|english|original|multi|dual|auto|default|unknown|und|none|n\/a|server|hq|hd|fhd|sd|4k|gs-25)(\b|[-_\s])/i.test(clean)) return true;
  const base = clean.split(/[-_\s]/)[0];
  if (NON_ENGLISH_CODES.has(clean) || NON_ENGLISH_CODES.has(base)) return false;
  return true;
}
function isValidMediaUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) return false;
  return true;
}
function isEdgeRuntime() {
  return typeof globalThis.WebSocketPair !== "undefined";
}
function apiBrowserHeaders(referer, extra = {}) {
  let origin = "";
  try {
    origin = new URL(referer).origin;
  } catch {
  }
  return {
    "User-Agent": UA,
    Referer: referer,
    ...origin ? { Origin: origin } : {},
    Accept: "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    "Sec-Fetch-Dest": "empty",
    ...extra
  };
}
function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function base64UrlToBytes(b64url) {
  let s = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return base64ToBytes(s);
}
function toArrayBuffer(bytes) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}
async function fetchPageScripts(pageUrl) {
  const get = /* @__PURE__ */ __name((u) => fetch(u, { headers: apiBrowserHeaders(u), signal: AbortSignal.timeout(15e3) }).then((r) => {
    if (!r.ok) throw new Error(`${u} ${r.status}`);
    return r.text();
  }), "get");
  const html = await get(pageUrl);
  const allSrcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))].map((s) => new URL(s, pageUrl)).filter((u) => u.origin === new URL(pageUrl).origin);
  const srcs = isEdgeRuntime() ? allSrcs.slice(0, 6) : allSrcs;
  const scripts = await Promise.all(srcs.map((u) => get(u.href).catch(() => "")));
  return [html, ...scripts];
}
function stringLiterals(code, body) {
  const re = new RegExp(`(["'\`])(${body})\\1`, "g");
  return [...code.matchAll(re)].map((m) => m[2]);
}
async function decryptWasmUrls(encB64, cfg) {
  if (isEdgeRuntime()) throw new Error("WASM decryption unavailable on edge runtime");
  let modPromise = wasmModuleCache.get(cfg.wasm_url || cfg.w || "");
  if (!modPromise) {
    modPromise = (async () => {
      if (cfg.wasm_url) {
        const r = await fetch(cfg.wasm_url, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(1e4)
        });
        return WebAssembly.compile(await r.arrayBuffer());
      }
      return WebAssembly.compile(toArrayBuffer(base64ToBytes(cfg.wasm || "")));
    })();
    wasmModuleCache.set(cfg.wasm_url || cfg.w || "", modPromise);
    modPromise.catch(() => wasmModuleCache.delete(cfg.wasm_url || cfg.w || ""));
  }
  const mod = await modPromise;
  const inst = await WebAssembly.instantiate(mod, {});
  const ex = inst.exports;
  const enc = base64ToBytes(encB64);
  const ptr = ex.alloc(enc.length);
  new Uint8Array(ex.memory.buffer, ptr, enc.length).set(enc);
  const len = ex.decrypt(ptr, enc.length);
  return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, ptr + 12, len)).split("\n").filter(Boolean);
}
function parseTokenResponse(text) {
  const t = String(text || "").trim();
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      const j = JSON.parse(t);
      return typeof j === "string" ? j : j?.token || j?.data || j?.string || j?.result || "";
    } catch {
    }
  }
  return t;
}
async function vidsrcExtractRaw(type, tmdbId, season, episode) {
  try {
    const isTV = type !== "movie";
    const srcPath = isTV ? `${tmdbId}/${season}/${episode}` : String(tmdbId);
    const apiResp = await fetch(`https://vidsrc.sh/vs_src.php?type=${isTV ? "tv" : "movie"}&id=${srcPath}`, {
      headers: apiBrowserHeaders("https://vidsrc.sh/", { Accept: "application/json, text/plain, */*" }),
      signal: AbortSignal.timeout(6e3)
    });
    const srcText = await apiResp.text();
    let src = "";
    try {
      src = JSON.parse(srcText)?.src || "";
    } catch {
      return [];
    }
    if (!src) return [];
    const landHtml = await fetch(src, {
      headers: apiBrowserHeaders("https://vidsrc.sh/", { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" }),
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.text());
    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (!cfgMatch) return [];
    const cfg = JSON.parse(cfgMatch[1]);
    const origin = new URL(src).origin;
    const playerHtml = await fetch(origin + cfg.playerUrl, {
      headers: apiBrowserHeaders(origin + "/", { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" }),
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.text());
    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return [];
    const config2 = JSON.parse(configMatch[1]);
    if (config2.rateLimited || !config2.apiToken) return [];
    const streamApiUrl = isTV ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls&api_token=${encodeURIComponent(config2.apiToken)}` : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls&api_token=${encodeURIComponent(config2.apiToken)}`;
    const json = await fetch(streamApiUrl, {
      headers: apiBrowserHeaders(origin + "/", { Accept: "application/json" }),
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.json());
    if (String(json?.status_code) !== "200" || !json.data) return [];
    let urls = [];
    if (typeof json.data.stream_urls === "string" && json.vs) {
      urls = await decryptWasmUrls(json.data.stream_urls, json.vs);
    } else if (Array.isArray(json.data.stream_urls)) {
      urls = json.data.stream_urls;
    }
    if (!urls.length) return [];
    const quality = json.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const hostHeaders = apiBrowserHeaders(origin + "/", { Accept: "application/json" });
    const hostTokens = /* @__PURE__ */ new Map();
    for (const u of urls) {
      if (!isValidMediaUrl(u)) continue;
      const host = new URL(u).origin;
      if (!hostTokens.has(host)) {
        hostTokens.set(
          host,
          fetch(`${host}/generate.php?api_token=${encodeURIComponent(config2.apiToken)}`, {
            headers: hostHeaders,
            signal: AbortSignal.timeout(5e3)
          }).then((r) => r.ok ? r.text() : "").then(parseTokenResponse).catch(() => "")
        );
      }
    }
    const streams = await Promise.all(
      urls.filter(isValidMediaUrl).map(async (u, i) => {
        const tk = await (hostTokens.get(new URL(u).origin) || Promise.resolve(""));
        const url = !tk ? u : u.includes("__TOKEN__") ? u.split("__TOKEN__").join(tk) : u + (u.includes("?") ? "&" : "?") + "token=" + tk;
        return {
          url,
          type: /\.mp4(\?|$)/i.test(u) ? "file" : "hls",
          provider: "vidsrc",
          providerName: `VidSrc ${i + 1}`,
          ...quality ? { quality } : {},
          headers: { Referer: origin + "/", Origin: origin }
        };
      })
    );
    return streams;
  } catch {
    return [];
  }
}
async function autoembedExtractRaw(type, tmdbId, season, episode) {
  try {
    const PLAYER = "https://player.autoembed.me";
    const isTV = type !== "movie";
    const path = isTV ? `/embed/tv/${tmdbId}/${season}/${episode}` : `/embed/movie/${tmdbId}`;
    const srcResp = await fetch(`${PLAYER}/embed/va_src.php?path=${encodeURIComponent(path)}`, {
      headers: apiBrowserHeaders(PLAYER + path, { Accept: "application/json, text/plain, */*" }),
      signal: AbortSignal.timeout(6e3)
    });
    if (!srcResp.ok) return [];
    const { src } = await srcResp.json();
    if (!src) return [];
    const origin = new URL(src).origin;
    const hostHeaders = apiBrowserHeaders(origin + "/");
    const page = await fetch(src, {
      headers: apiBrowserHeaders(PLAYER + "/", { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" }),
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.text());
    const cfgJson = page.match(/const CONFIG = (\{.*?\});\s*\n/s)?.[1];
    if (!cfgJson) return [];
    const cfg = JSON.parse(cfgJson);
    if (cfg.rateLimited || !cfg.apiToken || !cfg.streamDataApiUrl) return [];
    const q = `tmdb=${tmdbId}&type=${isTV ? "tv" : "movie"}${isTV ? `&season=${season}&episode=${episode}` : ""}`;
    const apiUrl = `${cfg.streamDataApiUrl}?${q}&stream_urls&api_token=${encodeURIComponent(cfg.apiToken)}`;
    const j = await fetch(apiUrl, {
      headers: { ...hostHeaders, Accept: "application/json" },
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.json());
    if (String(j?.status_code) !== "200" || !j.data) return [];
    let urls = j.data.stream_urls;
    const va = j.vp || j.va;
    if (typeof urls === "string" && va) {
      urls = await decryptWasmUrls(urls, va);
    }
    if (!Array.isArray(urls) || !urls.length) return [];
    const quality = j.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const tokens = /* @__PURE__ */ new Map();
    const tokenFor = /* @__PURE__ */ __name((o) => {
      if (!tokens.has(o)) {
        tokens.set(
          o,
          fetch(`${o}/generate.php?api_token=${encodeURIComponent(cfg.apiToken)}`, {
            headers: hostHeaders,
            signal: AbortSignal.timeout(5e3)
          }).then((r) => r.ok ? r.text() : "").then(parseTokenResponse).catch(() => "")
        );
      }
      return tokens.get(o);
    }, "tokenFor");
    const streams = await Promise.all(
      urls.filter(isValidMediaUrl).map(async (u, i) => {
        const tk = await tokenFor(new URL(u).origin);
        const url = !tk ? u : u.includes("__TOKEN__") ? u.split("__TOKEN__").join(tk) : u + (u.includes("?") ? "&" : "?") + "token=" + tk;
        return {
          url,
          type: /\.mp4(\?|$)/i.test(u) ? "file" : "hls",
          provider: "autoembed",
          providerName: `AutoEmbed ${i + 1}`,
          ...quality ? { quality } : {},
          headers: { Referer: origin + "/", Origin: origin }
        };
      })
    );
    return streams;
  } catch {
    return [];
  }
}
async function vixsrcAttempt(pathId, isTV, season, episode) {
  const BASE = "https://vixsrc.to";
  try {
    const path = isTV ? `/tv/${pathId}/${season}/${episode}` : `/movie/${pathId}`;
    const api = await fetch(BASE + "/api" + path, {
      headers: apiBrowserHeaders(BASE + path, { Accept: "application/json" }),
      signal: AbortSignal.timeout(7e3)
    });
    if (!api.ok) return [];
    const { src } = await api.json();
    if (!src) return [];
    const embed = await fetch(src.startsWith("http") ? src : BASE + src, {
      headers: apiBrowserHeaders(BASE + path, { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" }),
      signal: AbortSignal.timeout(7e3)
    });
    if (!embed.ok) return [];
    const html = await embed.text();
    const token = html.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/)?.[1];
    const expires = html.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/)?.[1];
    const url = html.match(/masterPlaylist[\s\S]*?url\s*:\s*['"]([^'"]+)['"]/)?.[1];
    if (!token || !expires || !url) return [];
    const fhd = /window\.canPlayFHD\s*=\s*true/.test(html);
    const u = new URL(url.replace(/\\\//g, "/"));
    u.searchParams.set("token", token);
    u.searchParams.set("expires", expires);
    if (fhd) u.searchParams.set("h", "1");
    u.searchParams.set("lang", "en");
    const finalUrl = u.toString();
    if (!isValidMediaUrl(finalUrl)) return [];
    return [
      {
        url: finalUrl,
        type: "hls",
        quality: fhd ? "1080p" : void 0,
        provider: "vixsrc",
        providerName: "VixSrc",
        headers: { Referer: BASE + "/", Origin: BASE }
      }
    ];
  } catch {
    return [];
  }
}
async function decryptVidrockUrl(enc, hexKey) {
  const buf = base64UrlToBytes(enc);
  if (buf.length < 28) throw new Error("ciphertext too short");
  const keyBytes = Uint8Array.from({ length: 32 }, (_, i) => parseInt(hexKey.slice(i * 2, i * 2 + 2), 16));
  const key = await crypto.subtle.importKey("raw", toArrayBuffer(keyBytes), { name: "AES-GCM" }, false, ["decrypt"]);
  const iv = buf.subarray(0, 12);
  const cipher = buf.subarray(12);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  return new TextDecoder().decode(plain);
}
async function vidrockExtractRaw(type, tmdbId, season, episode) {
  const BASE = "https://vidrock.net";
  const PLAY_HEADERS = { Referer: BASE + "/", Origin: BASE };
  try {
    const isTV = type !== "movie";
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const headers = apiBrowserHeaders(`${BASE}/${path}`, { Accept: "application/json" });
    const resp = await fetch(`${BASE}/api/${path}`, { headers, signal: AbortSignal.timeout(1e4) });
    if (!resp.ok) return [];
    const data = await resp.json();
    const slug = /* @__PURE__ */ __name((n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "main", "slug");
    const lists = await Promise.all(
      Object.entries(data || {}).map(async ([name, src]) => {
        if (!src?.url || !isEnglishLanguageTag(src.language)) return [];
        let url;
        try {
          url = await VIDROCK_KEY.use((k) => decryptVidrockUrl(src.url, k));
        } catch {
          return [];
        }
        if (!isValidMediaUrl(url)) return [];
        const providerId = `vidrock-${slug(name)}`;
        const isExplicitEn = /^(en|eng|english)$/i.test(String(src.language || "").trim());
        if (src.type !== "hls" && !/\.(mp4|mkv|m3u8)(\?|$)/i.test(url)) {
          try {
            const r = await fetch(url, { headers, signal: AbortSignal.timeout(8e3) });
            if ((r.headers.get("content-type") || "").includes("application/json")) {
              const list = await r.json();
              if (Array.isArray(list) && list[0]?.resolution && list[0]?.url) {
                return list.filter((q) => isValidMediaUrl(q?.url)).sort((a, b) => b.resolution - a.resolution).map((q) => ({
                  url: String(q.url).trim(),
                  type: /\.m3u8/i.test(q.url) ? "hls" : "file",
                  quality: q.resolution + "p",
                  provider: providerId,
                  providerName: "VidRock " + name,
                  headers: PLAY_HEADERS,
                  englishVerified: isExplicitEn
                }));
              }
            }
          } catch {
          }
        }
        return [
          {
            url: url.trim(),
            type: src.type === "mp4" ? "file" : "hls",
            provider: providerId,
            providerName: "VidRock " + name,
            headers: PLAY_HEADERS,
            englishVerified: isExplicitEn
          }
        ];
      })
    );
    return lists.flat();
  } catch {
    return [];
  }
}
async function vidzeeExtractRaw(type, tmdbId, season, episode) {
  const PLAYER = "https://player.vidzee.wtf";
  const CORE = "https://core.vidzee.wtf";
  const HEADERS = apiBrowserHeaders(PLAYER + "/", { Accept: "application/json" });
  try {
    const isTV = type !== "movie";
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const langs = await fetch(`${CORE}/streams/languages/${path}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(6e3)
    }).then((r) => r.ok ? r.json() : {}).then((d) => Array.isArray(d?.languages) ? d.languages : []).catch(() => []);
    const englishLangs = langs.filter((l) => /^(en|eng|english)$/i.test(String(l).trim()));
    const servers = [
      { id: "v6:English", label: "English" },
      ...englishLangs.map((l) => ({ id: "v4:" + l, label: "Acme " + l })),
      ...isTV ? [] : [{ id: "peak", label: "Peak" }],
      { id: "dcloud", label: "Dcloud" },
      { id: "tik", label: "TCloud" }
    ];
    const results = await Promise.all(
      servers.map(async (server) => {
        try {
          const r = await fetch(`${CORE}/streams/${path}?s=${encodeURIComponent(server.id)}`, {
            headers: HEADERS,
            signal: AbortSignal.timeout(1e4)
          });
          if (!r.ok) return null;
          const data = await r.json();
          if (!data?.url || data.c) return null;
          if (!isValidMediaUrl(data.url) || !isEnglishLanguageTag(data.language || data.lang)) return null;
          const headers = data.headers && Object.keys(data.headers).length ? data.headers : { Referer: PLAYER + "/", Origin: PLAYER };
          return {
            url: String(data.url).trim(),
            type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? "file" : "hls",
            provider: `vidzee-${server.id.replace(/[^a-z0-9]/gi, "").toLowerCase()}`,
            providerName: "VidZee " + server.label,
            headers,
            englishVerified: /english/i.test(server.label) || /^(en|eng|english)$/i.test(String(data.language || data.lang || "").trim())
          };
        } catch {
          return null;
        }
      })
    );
    return results.filter((x) => Boolean(x));
  } catch {
    return [];
  }
}
async function vidoraExtract(base, providerId, providerName, sourceKey, type, tmdbId, season, episode, keyOverride) {
  const isTV = type !== "movie";
  const path = isTV ? `/v1/tv/${tmdbId}/${season}/${episode}` : `/v1/movie/${tmdbId}`;
  const page = isTV ? `${base}/tv/${tmdbId}/${season}/${episode}` : `${base}/movie/${tmdbId}`;
  const qs = sourceKey ? `?source=${encodeURIComponent(sourceKey)}` : "";
  try {
    const r = await fetch(`${base}/api/vidora${path}${qs}`, {
      headers: apiBrowserHeaders(page, { "x-player-key": keyOverride || VIDORA_PLAYER_KEY, Accept: "application/json" }),
      signal: AbortSignal.timeout(8e3)
    });
    if (!r.ok) return [];
    const data = await r.json().catch(() => null);
    if (!data?.result) return [];
    const rawList = [];
    if (Array.isArray(data.sources)) {
      for (const s of data.sources) if (s?.url) rawList.push(String(s.url));
    }
    if (data.source?.url) rawList.push(String(data.source.url));
    if (typeof data.url === "string") rawList.push(data.url);
    return rawList.filter((u) => isValidMediaUrl(u) && !/dash-mpd|\.mpd(\?|$)/i.test(u)).map((url) => ({
      url: url.trim(),
      type: /\.(mp4|mkv|webm)(\?|$)/i.test(url) ? "file" : "hls",
      provider: providerId,
      providerName,
      headers: { Referer: base + "/", Origin: base }
    }));
  } catch {
    return [];
  }
}
async function vidprimeExtractRaw(type, tmdbId, season, episode) {
  const SERVERS = [
    ["x9pv", "Helix"],
    ["w7dn", "Orion"],
    ["vjej", "Zenith"]
  ];
  const res = await Promise.all(
    SERVERS.map(
      ([key, label]) => vidoraExtract("https://vidprime.top", `vidprime-${key}`, `VidPrime ${label}`, key, type, tmdbId, season, episode)
    )
  );
  return res.flat();
}
async function vidsparkExtractRaw(type, tmdbId, season, episode) {
  const BASE = "https://vidspark.to";
  const isTV = type !== "movie";
  const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
  try {
    const resp = await VIDSPARK_KEY.use(async (key) => {
      const r = await fetch(`${BASE}/api/vidora/v1${path}`, {
        headers: apiBrowserHeaders(BASE + path, { "x-player-key": key, Accept: "application/json" }),
        signal: AbortSignal.timeout(8e3)
      });
      if (r.status === 401) throw new Error("api 401");
      return r;
    });
    const data = await resp.json().catch(() => null);
    if (!data?.result) return [];
    return (data.sources || []).filter((s) => isValidMediaUrl(s?.url)).map((s) => ({
      url: String(s.url).trim(),
      type: String(s.url).includes(".m3u8") ? "hls" : "file",
      provider: "vidspark",
      providerName: "VidSpark",
      headers: { Referer: BASE + "/", Origin: BASE }
    }));
  } catch {
    return [];
  }
}
async function twoembedAttempt(pathId, isTV, season, episode) {
  const BASE = "https://vidsrc.buzz";
  const API = BASE + "/pl/api.php";
  const MAX_MINTS = isEdgeRuntime() ? 0 : 4;
  const browserHeaders = {
    "User-Agent": UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "iframe",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "cross-site",
    "Upgrade-Insecure-Requests": "1"
  };
  const getJson = /* @__PURE__ */ __name(async (url) => {
    try {
      const r = await fetch(url, {
        headers: apiBrowserHeaders(BASE + "/", { Accept: "application/json, text/plain, */*" }),
        signal: AbortSignal.timeout(7e3)
      });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  }, "getJson");
  try {
    const path = isTV ? `/embed/tv/${pathId}/${season}/${episode}` : `/embed/movie/${pathId}`;
    let embedUrl = BASE + path;
    try {
      const ccHtml = await fetch(`https://www.2embed.cc${path}`, {
        headers: { ...browserHeaders, Referer: "https://www.2embed.cc/" },
        signal: AbortSignal.timeout(8e3)
      }).then((r) => r.text());
      const buzzUrl = ccHtml.match(/https:\/\/vidsrc\.buzz\/embed\/[^"'\s]+/)?.[0];
      if (buzzUrl) embedUrl = buzzUrl;
    } catch {
    }
    const resp = await fetch(embedUrl, {
      headers: { ...browserHeaders, Referer: "https://www.2embed.cc/" },
      signal: AbortSignal.timeout(8e3)
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    let q = null;
    {
      const qStart = html.indexOf("var Q =");
      if (qStart >= 0) {
        const open = html.indexOf("{", qStart);
        if (open >= 0) {
          let depth = 0;
          let inStr = false;
          let esc = false;
          for (let j = open; j < html.length; j++) {
            const ch = html[j];
            if (inStr) {
              if (esc) esc = false;
              else if (ch === "\\") esc = true;
              else if (ch === '"') inStr = false;
            } else if (ch === '"') inStr = true;
            else if (ch === "{") depth++;
            else if (ch === "}") {
              depth--;
              if (depth === 0) {
                try {
                  q = JSON.parse(html.slice(open, j + 1));
                } catch {
                }
                break;
              }
            }
          }
        }
      }
    }
    if (!q) return [];
    const servers = q.ssr?.servers || [];
    if (!q.t || !servers.length) return [];
    const englishOnlyServers = servers.filter((s) => !NON_ENGLISH_NAME_REGEX.test(String(s.name || "")));
    const ordered = [
      ...englishOnlyServers.filter((s) => /\benglish\b/i.test(s.name) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => !/\benglish\b/i.test(s.name) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => /XPM/i.test(s.name))
    ];
    if (!ordered.length) return [];
    const chunks = [];
    for (let i = 0; i < ordered.length; i += 6) chunks.push(ordered.slice(i, i + 6).map((s) => s.ref));
    const cands = (await Promise.all(
      chunks.map(async (refs) => {
        const d = await getJson(`${API}?a=race&refs=${encodeURIComponent(refs.join(","))}`);
        return d?.cands || [];
      })
    )).flat();
    const have = new Set(cands.map((c) => c.ref));
    const missing = ordered.filter((s) => !have.has(s.ref) && !/XPM/i.test(s.name)).slice(0, MAX_MINTS);
    const minted = await Promise.all(
      missing.map(async (s) => {
        const d = await getJson(`${API}?a=play&ref=${encodeURIComponent(s.ref)}&t=${encodeURIComponent(q.t)}`);
        return d?.url ? { ref: s.ref, url: String(d.url), type: d.type ? String(d.type) : void 0 } : null;
      })
    );
    const refToName = new Map(ordered.map((s) => [s.ref, s.name]));
    const allCands = [
      ...cands.filter((c) => refToName.has(c.ref)),
      ...minted.filter((x) => x !== null)
    ];
    const checked = await Promise.all(
      allCands.map(async (c) => {
        const url = new URL(c.url, BASE + "/").href;
        if (!isValidMediaUrl(url)) return null;
        if (!isEdgeRuntime() && !url.startsWith(BASE + "/_stream?")) {
          try {
            const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(5e3) });
            if (!r.ok || !(await r.text()).startsWith("#EXTM3U")) return null;
          } catch {
            return null;
          }
        }
        const serverName = refToName.get(c.ref) || "";
        return {
          url,
          type: c.type === "mp4" ? "file" : "hls",
          englishVerified: /\benglish\b/i.test(serverName)
        };
      })
    );
    const seen = /* @__PURE__ */ new Set();
    const results = [];
    for (const s of checked) {
      if (!s || seen.has(s.url)) continue;
      seen.add(s.url);
      results.push({
        url: s.url,
        type: s.type,
        provider: "twoembed",
        providerName: s.englishVerified ? "2Embed English" : "2Embed",
        headers: { Referer: BASE + "/", Origin: BASE },
        englishVerified: s.englishVerified
      });
    }
    return results;
  } catch {
    return [];
  }
}
function firstNonEmpty(...fns) {
  return async (...args) => {
    for (const fn of fns) {
      const streams = await fn(...args);
      if (streams.length) return streams;
    }
    return [];
  };
}
var UA, VIDORA_PLAYER_KEY, NON_ENGLISH_CODES, NON_ENGLISH_NAME_REGEX, RotatingKey, wasmModuleCache, VIDROCK_KEY, VIDSPARK_KEY, OWN_PROVIDERS;
var init_x8rrExtractors = __esm({
  "src/server/x8rrExtractors.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
    VIDORA_PLAYER_KEY = "f3b72e73c80c9a996574379798703796a1936efa3516a7105cb0e43048b46b5a";
    NON_ENGLISH_CODES = /* @__PURE__ */ new Set([
      "es",
      "spa",
      "fr",
      "fra",
      "fre",
      "de",
      "deu",
      "ger",
      "it",
      "ita",
      "pt",
      "por",
      "pob",
      "ru",
      "rus",
      "ar",
      "ara",
      "zh",
      "zho",
      "chi",
      "hi",
      "hin",
      "ja",
      "jpn",
      "ko",
      "kor",
      "nl",
      "nld",
      "dut",
      "pl",
      "pol",
      "tr",
      "tur",
      "vi",
      "vie",
      "sv",
      "swe",
      "no",
      "nor",
      "da",
      "dan",
      "fi",
      "fin",
      "el",
      "ell",
      "gre",
      "he",
      "heb",
      "th",
      "tha",
      "id",
      "ind",
      "uk",
      "ukr",
      "ro",
      "ron",
      "rum",
      "cs",
      "ces",
      "cze",
      "hu",
      "hun",
      "ta",
      "tam",
      "te",
      "tel",
      "ml",
      "mal",
      "kn",
      "kan",
      "bn",
      "ben",
      "mr",
      "mar",
      "pa",
      "pan",
      "ur",
      "urd",
      "fa",
      "fas",
      "per",
      "tl",
      "fil",
      "ms",
      "msa",
      "hr",
      "hrv",
      "bg",
      "bul",
      "sr",
      "srp",
      "sl",
      "slv",
      "et",
      "est"
    ]);
    NON_ENGLISH_NAME_REGEX = /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|vf|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|vost)\b/i;
    __name(isEnglishLanguageTag, "isEnglishLanguageTag");
    __name(isValidMediaUrl, "isValidMediaUrl");
    __name(isEdgeRuntime, "isEdgeRuntime");
    __name(apiBrowserHeaders, "apiBrowserHeaders");
    __name(base64ToBytes, "base64ToBytes");
    __name(base64UrlToBytes, "base64UrlToBytes");
    __name(toArrayBuffer, "toArrayBuffer");
    __name(fetchPageScripts, "fetchPageScripts");
    __name(stringLiterals, "stringLiterals");
    RotatingKey = class {
      constructor(name, fallback, discover) {
        this.name = name;
        this.fallback = fallback;
        this.discover = discover;
        this.lastRefresh = 0;
        this.refreshing = null;
        this.current = fallback;
      }
      static {
        __name(this, "RotatingKey");
      }
      async use(fn) {
        const tried = this.current;
        try {
          return await fn(tried);
        } catch (err) {
          const candidates = await this.refresh();
          for (const k of candidates) {
            if (k === tried) continue;
            try {
              const out = await fn(k);
              this.current = k;
              return out;
            } catch {
            }
          }
          throw err;
        }
      }
      refresh() {
        if (this.refreshing) return this.refreshing;
        if (Date.now() - this.lastRefresh < 10 * 60 * 1e3) return Promise.resolve([]);
        this.lastRefresh = Date.now();
        this.refreshing = this.discover().then((list) => [...new Set(list)]).catch(() => []).finally(() => {
          this.refreshing = null;
        });
        return this.refreshing;
      }
    };
    wasmModuleCache = /* @__PURE__ */ new Map();
    __name(decryptWasmUrls, "decryptWasmUrls");
    __name(parseTokenResponse, "parseTokenResponse");
    __name(vidsrcExtractRaw, "vidsrcExtractRaw");
    __name(autoembedExtractRaw, "autoembedExtractRaw");
    __name(vixsrcAttempt, "vixsrcAttempt");
    VIDROCK_KEY = new RotatingKey(
      "vidrock",
      "",
      () => fetchPageScripts("https://vidrock.net/movie/550").then(
        (pages) => pages.flatMap((c) => stringLiterals(c, "[0-9a-fA-F]{64}"))
      )
    );
    __name(decryptVidrockUrl, "decryptVidrockUrl");
    __name(vidrockExtractRaw, "vidrockExtractRaw");
    __name(vidzeeExtractRaw, "vidzeeExtractRaw");
    __name(vidoraExtract, "vidoraExtract");
    VIDSPARK_KEY = new RotatingKey(
      "vidspark",
      "3a67e8866ae1d2bb9e81fe7f73315a86eb3bdf5e3e755c7554c8be6910aa6b13",
      () => fetchPageScripts("https://vidspark.to/movie/550").then(
        (pages) => pages.flatMap((c) => stringLiterals(c, "[0-9a-fA-F]{64}"))
      )
    );
    __name(vidprimeExtractRaw, "vidprimeExtractRaw");
    __name(vidsparkExtractRaw, "vidsparkExtractRaw");
    __name(twoembedAttempt, "twoembedAttempt");
    __name(firstNonEmpty, "firstNonEmpty");
    OWN_PROVIDERS = [
      { id: "vidsrc", name: "VidSrc", extract: firstNonEmpty(vidsrcExtractRaw, autoembedExtractRaw) },
      { id: "vixsrc", name: "VixSrc", extract: /* @__PURE__ */ __name(async () => [], "extract") },
      // replaced by engine wrapper (IMDb-first)
      { id: "vidrock", name: "VidRock", extract: vidrockExtractRaw },
      { id: "vidzee", name: "VidZee", extract: vidzeeExtractRaw },
      { id: "vidprime", name: "VidPrime", extract: vidprimeExtractRaw },
      { id: "vidspark", name: "VidSpark", extract: vidsparkExtractRaw },
      { id: "twoembed", name: "2Embed", extract: /* @__PURE__ */ __name(async () => [], "extract") }
      // replaced by engine wrapper (IMDb-first)
    ];
  }
});

// src/server/x8rrMoviesEngine.ts
function childUrl(ref2, base, token) {
  let abs = new URL(ref2, base).href;
  if (token && !abs.includes("token=")) abs += (abs.includes("?") ? "&" : "?") + "token=" + token;
  return abs;
}
function upstreamHeaders(url, extra = {}) {
  let mediaOrigin = "/";
  try {
    mediaOrigin = new URL(url).origin + "/";
  } catch {
  }
  const out = {
    "User-Agent": UA2,
    Accept: "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: mediaOrigin,
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "cross-site",
    "Sec-Fetch-Dest": "empty"
  };
  let originDropped = false;
  for (const [k, v] of Object.entries(extra)) {
    for (const have of Object.keys(out)) if (have.toLowerCase() === k.toLowerCase()) delete out[have];
    if (k.toLowerCase() === "origin" && v === null) originDropped = true;
    if (v !== null) out[k] = v;
  }
  const hasOrigin = Object.keys(out).some((k) => k.toLowerCase() === "origin");
  const refKey = Object.keys(out).find((k) => k.toLowerCase() === "referer");
  if (!hasOrigin && !originDropped && refKey) {
    try {
      out["Origin"] = new URL(out[refKey]).origin;
    } catch {
    }
  }
  return out;
}
function isNonEnglishAudioLine(trimmedLine) {
  if (!trimmedLine.startsWith("#EXT-X-MEDIA:") || !trimmedLine.includes("TYPE=AUDIO")) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : "").toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : "").toLowerCase().trim();
  if (lang) {
    const baseLang = lang.split(/[-_]/)[0];
    if (baseLang === "en" || baseLang === "eng") return false;
    if (NON_ENGLISH_CODES2.has(lang) || NON_ENGLISH_CODES2.has(baseLang)) return true;
  }
  if (name && NON_ENGLISH_NAME_REGEX2.test(name)) return true;
  return false;
}
function isExplicitEnglishAudioLine(trimmedLine) {
  if (!trimmedLine.startsWith("#EXT-X-MEDIA:") || !trimmedLine.includes("TYPE=AUDIO")) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : "").toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : "").toLowerCase().trim();
  const baseLang = lang.split(/[-_]/)[0];
  return baseLang === "en" || baseLang === "eng" || /\b(english|eng|original)\b/i.test(name);
}
function getEnvVar(name) {
  try {
    return typeof process !== "undefined" && process.env ? process.env[name] : void 0;
  } catch {
    return void 0;
  }
}
function isValidMediaUrl2(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) return false;
  return true;
}
function tmdbKey() {
  return getEnvVar("TMDB_API_KEY") || getEnvVar("VITE_TMDB_API_KEY") || TMDB_DEFAULT_KEY;
}
async function resolveNumericTmdbId(type, rawId) {
  const clean = String(rawId || "").trim();
  if (!clean) return "";
  if (/^\d+$/.test(clean)) return clean;
  const key = `${type}:${clean}`;
  const cached = numericTmdbCache.get(key);
  if (cached && Date.now() - cached.at < 36e5) return cached.tmdbId;
  let resolved = "";
  if (/^tt\d+$/i.test(clean)) {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/find/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(tmdbKey())}&external_source=imdb_id`,
        { headers: { "User-Agent": UA2 }, signal: AbortSignal.timeout(8e3) }
      );
      if (resp.ok) {
        const data = await resp.json();
        const matched = type === "tv" ? data?.tv_results?.[0]?.id || data?.movie_results?.[0]?.id : data?.movie_results?.[0]?.id || data?.tv_results?.[0]?.id;
        if (matched) resolved = String(matched);
      }
    } catch {
    }
  }
  if (!resolved) {
    const digitsOnly = clean.match(/^(\d+)/)?.[1];
    resolved = digitsOnly || clean;
  }
  numericTmdbCache.set(key, { at: Date.now(), tmdbId: resolved });
  return resolved;
}
async function resolveImdbIdFromTmdb(type, tmdbId) {
  const key = `${type}:${tmdbId}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 36e5) return hit.imdbId;
  const existing = imdbInflight.get(key);
  if (existing) return existing;
  const p = resolveImdbIdFromTmdbUncached(type, tmdbId).finally(() => imdbInflight.delete(key));
  imdbInflight.set(key, p);
  return p;
}
async function resolveImdbIdFromTmdbUncached(type, tmdbId) {
  if (/^tt\d+$/.test(tmdbId)) return tmdbId;
  const key = `${type}:${tmdbId}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 36e5) return hit.imdbId;
  try {
    const resp = await fetch(
      `https://api.themoviedb.org/3/${type}/${encodeURIComponent(tmdbId)}/external_ids?api_key=${encodeURIComponent(tmdbKey())}`,
      { headers: { "User-Agent": UA2 }, signal: AbortSignal.timeout(6e3) }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const imdbId = data?.imdb_id && /^tt\d+$/.test(data.imdb_id) ? data.imdb_id : null;
    imdbIdCache.set(key, { at: Date.now(), imdbId });
    return imdbId;
  } catch {
    return null;
  }
}
async function getExpectedRuntimeSecDeduped(type, tmdbId, season, episode) {
  const key = `${type}:${tmdbId}:${season ?? ""}:${episode ?? ""}`;
  const hit = expectedRuntimeCache.get(key);
  if (hit && Date.now() - hit.at < 36e5) return hit.sec;
  const existing = runtimeInflight.get(key);
  if (existing) return existing;
  const p = getExpectedRuntimeSecUncached(type, tmdbId, season, episode).finally(() => runtimeInflight.delete(key));
  runtimeInflight.set(key, p);
  return p;
}
async function getExpectedRuntimeSecUncached(type, tmdbId, season, episode) {
  const key = `${type}:${tmdbId}:${season ?? ""}:${episode ?? ""}`;
  const hit = expectedRuntimeCache.get(key);
  if (hit && Date.now() - hit.at < 36e5) return hit.sec;
  let sec = null;
  try {
    const apiKey = tmdbKey();
    const url = type === "movie" ? `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}` : `https://api.themoviedb.org/3/tv/${tmdbId}/season/${Number(season) || 1}/episode/${Number(episode) || 1}?api_key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, { headers: { "User-Agent": UA2 }, signal: AbortSignal.timeout(5e3) });
    if (resp.ok) {
      const data = await resp.json();
      const mins = Number(data?.runtime) || 0;
      if (mins > 0) sec = mins * 60;
      else if (type === "tv") {
        const showResp = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`, {
          headers: { "User-Agent": UA2 },
          signal: AbortSignal.timeout(5e3)
        });
        if (showResp.ok) {
          const show = await showResp.json();
          const avg = Array.isArray(show?.episode_runtime) ? Number(show.episode_runtime[0]) || 0 : 0;
          if (avg > 0) sec = avg * 60;
        }
      }
    }
  } catch {
  }
  expectedRuntimeCache.set(key, { at: Date.now(), sec });
  if (expectedRuntimeCache.size > 500) {
    const oldest = expectedRuntimeCache.keys().next().value;
    if (oldest) expectedRuntimeCache.delete(oldest);
  }
  return sec;
}
async function looksLikeMedia(r) {
  if (!r.ok || !r.body) return false;
  const reader = r.body.getReader();
  const chunks = [];
  let n = 0;
  while (n < MIN_SEGMENT_BYTES) {
    const c = await reader.read();
    if (c.done) break;
    if (c.value) {
      chunks.push(c.value);
      n += c.value.length;
    }
  }
  reader.cancel().catch(() => {
  });
  if (n < MIN_SEGMENT_BYTES) return false;
  const firstChunk = chunks[0]?.subarray(0, 32) || new Uint8Array(0);
  const head = new TextDecoder().decode(firstChunk).trimStart();
  return !head.startsWith("<") && !head.startsWith("{");
}
async function isAlive(stream, expectedSec, opts) {
  if (!isValidMediaUrl2(stream.url)) return "dead";
  if (NON_ENGLISH_NAME_REGEX2.test(`${stream.providerName} ${stream.url}`)) return "dead";
  const edge = isEdgeWorkerRuntime();
  const get = /* @__PURE__ */ __name((url, extra = {}) => fetch(url, {
    headers: { ...upstreamHeaders(url, stream.headers), ...extra },
    signal: AbortSignal.timeout(edge ? 8e3 : CHECK_TIMEOUT)
  }), "get");
  try {
    if (stream.type !== "hls") {
      const r = await get(stream.url, { Range: "bytes=0-0" });
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      if (r.ok && !ct.includes("text/html") && !ct.includes("application/json")) {
        r.body?.cancel().catch(() => {
        });
        return "live";
      }
      r.body?.cancel().catch(() => {
      });
      if (r.status === 404 || r.status === 410 || ct.includes("text/html")) return "dead";
      return "unverified";
    }
    let url = stream.url;
    const maxDepth = edge ? 1 : 3;
    for (let depth = 0; depth < maxDepth; depth++) {
      let r = await get(url);
      if (r.status === 404 || r.status === 410) return "dead";
      let ct = (r.headers.get("content-type") || "").toLowerCase();
      let text = r.ok ? await r.text() : "";
      if (r.status === 401 || r.status === 403) {
        r.body?.cancel().catch(() => {
        });
        const mediaOrigin = new URL(url).origin;
        const alt = await get(url, { Referer: mediaOrigin + "/", Origin: mediaOrigin }).catch(() => null);
        if (!alt) return "unverified";
        if (alt.status === 401 || alt.status === 403) {
          alt.body?.cancel().catch(() => {
          });
          return edge ? "dead" : "unverified";
        }
        if (alt.status === 404 || alt.status === 410) return "dead";
        r = alt;
        ct = (r.headers.get("content-type") || "").toLowerCase();
        text = r.ok ? await r.text() : "";
      }
      if (!text) return "unverified";
      if (ct.includes("text/html") || text.trimStart().startsWith("<")) return "dead";
      if (!text.trimStart().startsWith("#EXTM3U")) return "unverified";
      const audioLines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("#EXT-X-MEDIA:") && l.includes("TYPE=AUDIO"));
      if (audioLines.length > 0) {
        const survivingAudio = audioLines.filter((l) => !isNonEnglishAudioLine(l));
        if (survivingAudio.length === 0) return "dead";
        const hadForeignTrack = audioLines.some((l) => isNonEnglishAudioLine(l));
        if (hadForeignTrack && !survivingAudio.some(isExplicitEnglishAudioLine)) return "dead";
        if (survivingAudio.some(isExplicitEnglishAudioLine)) stream.englishVerified = true;
      }
      const ref2 = text.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("#"));
      if (!ref2) return "unverified";
      if (edge) {
        if (!opts?.edgeVariantCheck) return "live";
        const vUrl = childUrl(ref2, r.url || url, new URL(url).searchParams.get("token"));
        try {
          const vr = await get(vUrl);
          if (vr.status === 404 || vr.status === 410 || vr.status === 401 || vr.status === 403) {
            vr.body?.cancel().catch(() => {
            });
            return "dead";
          }
          if (!vr.ok) return "unverified";
          const vct = (vr.headers.get("content-type") || "").toLowerCase();
          const vtext = await vr.text();
          if (vct.includes("text/html") || vtext.trimStart().startsWith("<") || !vtext.trimStart().startsWith("#EXTM3U")) return "dead";
          return "live";
        } catch (e) {
          return e?.name === "TimeoutError" ? "unverified" : "dead";
        }
      }
      const next = childUrl(ref2, r.url || url, new URL(url).searchParams.get("token"));
      if (!text.includes("#EXT-X-STREAM-INF")) {
        if (text.includes("#EXTINF:")) {
          let totalSec = 0;
          for (const m of text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) totalSec += parseFloat(m[1]) || 0;
          const isEndList = text.includes("#EXT-X-ENDLIST");
          const isDecoyHost = /dragonballzfans\.xyz/i.test(url) || /dragonballzfans\.xyz/i.test(stream.url);
          if (totalSec > 0 && expectedSec && expectedSec > 120) {
            if (totalSec < expectedSec * 0.55 || totalSec > expectedSec * 1.9) return "dead";
          } else if (totalSec > 0 && (isDecoyHost && totalSec <= 135 || isEndList && totalSec <= 95)) {
            return "dead";
          }
        }
        const ok = await looksLikeMedia(await get(next, { Range: "bytes=0-2047" })).catch(() => false);
        return ok ? "live" : "unverified";
      }
      url = next;
    }
    return "unverified";
  } catch (e) {
    if (edge && e?.name !== "TimeoutError" && e?.name !== "AbortError") return "dead";
    return "unverified";
  }
}
function withTimeout(promise, ms, fallback) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    })
  ]).finally(() => {
    if (timer !== void 0) clearTimeout(timer);
  });
}
function getAllTasks(_type) {
  const core = OWN_PROVIDERS.map((p) => {
    if (p.id === "vixsrc") return { ...p, extract: vixsrcTaskExtract };
    if (p.id === "twoembed") return { ...p, extract: twoembedTaskExtract };
    return p;
  });
  const byId = /* @__PURE__ */ new Map();
  for (const t of core) byId.set(t.id, t);
  for (const t of EXTRA_PROVIDERS.values()) byId.set(t.id, t);
  return [...byId.values()];
}
function getActiveProviders(type, requestedProvider) {
  const ordered = getAllTasks(type);
  const filter = (requestedProvider || "").trim().toLowerCase();
  if (filter && filter !== "auto" && filter !== "all") {
    const exact = ordered.filter((p) => p.id.toLowerCase() === filter || p.name.toLowerCase() === filter);
    if (exact.length > 0) return exact;
  }
  return ordered;
}
function listMovieProviders() {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const p of getAllTasks("movie")) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, name: p.name, sourceProvider: p.id });
  }
  return out;
}
async function listMovieProvidersAsync() {
  return listMovieProviders();
}
function storeCache(key, streams) {
  if (!streams.length) return;
  streamCache.delete(key);
  streamCache.set(key, { at: Date.now(), streams });
  if (streamCache.size > CACHE_MAX) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
}
function sortAndDedupeStreams(list) {
  const seenUrls = /* @__PURE__ */ new Set();
  const unique = [];
  for (const s of list) {
    const k = s.url.trim();
    if (seenUrls.has(k)) continue;
    seenUrls.add(k);
    unique.push(s);
  }
  const rank = /* @__PURE__ */ __name((s) => {
    const label = `${s.quality || ""} ${s.providerName || ""}`.toLowerCase();
    let r = 1;
    if (/\b1080p?\b/.test(label) || /\b(4k|2160p?)\b/.test(label)) r = 0;
    else if (/\b(hd|720p?)\b/.test(label)) r = 1;
    if (s.provider === "cinesrc") r += 2;
    return r;
  }, "rank");
  return unique.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s);
}
async function scrapeMovieStreams(type, tmdbId, season, episode, bypassCache = false, requestedProvider, options) {
  const cleanId = await resolveNumericTmdbId(type, tmdbId);
  if (!cleanId) return [];
  const cleanSeason = type === "tv" ? Math.max(1, Number(season) || 1) : void 0;
  const cleanEpisode = type === "tv" ? Math.max(1, Number(episode) || 1) : void 0;
  const cleanProvider = (requestedProvider || "").trim().toLowerCase();
  const providerScope = cleanProvider && cleanProvider !== "all" && cleanProvider !== "auto" ? cleanProvider : "all";
  const mode = options?.mode || "auto";
  const key = ["en", type, cleanId, cleanSeason ?? "", cleanEpisode ?? "", providerScope, mode].join(":");
  const fullAutoKey = ["en", type, cleanId, cleanSeason ?? "", cleanEpisode ?? "", "all", "auto"].join(":");
  const edge = isEdgeWorkerRuntime();
  const edgeScale = edge ? 0.6 : 1;
  const expectedRuntimePromise = getExpectedRuntimeSecDeduped(type, cleanId, cleanSeason, cleanEpisode).catch(() => null);
  const emit2 = /* @__PURE__ */ __name((event) => {
    try {
      options?.onProgress?.(event);
    } catch {
    }
  }, "emit");
  if (!bypassCache && mode !== "fallback") {
    const hit = streamCache.get(key) || (providerScope === "all" ? streamCache.get(fullAutoKey) : void 0);
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      const first = hit.streams[0];
      if (first) {
        emit2({
          phase: first.provider.startsWith("pstream-") ? "pstream" : "fallback",
          providerId: first.provider,
          providerName: first.providerName,
          state: "connected",
          message: `Connected to ${first.providerName}`
        });
      }
      return hit.streams;
    }
  }
  const scoped = providerScope !== "all";
  let allProviders = getActiveProviders(type, providerScope);
  if (!scoped && edge) {
    allProviders = allProviders.filter(
      (p) => EDGE_LIGHT_PROVIDER_IDS.has(p.id) || p.id.startsWith("vidrock-") || p.id.startsWith("vidzee-")
    );
  }
  if (!allProviders.length) return [];
  const liveSlots = allProviders.map(() => []);
  const fallbackSlots = allProviders.map(() => []);
  const aliveCheckCache = /* @__PURE__ */ new Map();
  const checkStreamAlive = /* @__PURE__ */ __name((stream, edgeVariantCheck = false) => {
    const cacheKey = edgeVariantCheck ? `${stream.url}#deep` : stream.url;
    const existing = aliveCheckCache.get(cacheKey);
    if (existing) return existing;
    const p = (async () => isAlive(stream, await expectedRuntimePromise, { edgeVariantCheck }))();
    aliveCheckCache.set(cacheKey, p);
    return p;
  }, "checkStreamAlive");
  const collectLiveOnly = /* @__PURE__ */ __name(() => sortAndDedupeStreams(liveSlots.flatMap((slot) => slot.filter((s) => Boolean(s)))), "collectLiveOnly");
  const collectSeeds = /* @__PURE__ */ __name(() => collect().filter((s) => !NON_ENGLISH_NAME_REGEX2.test(`${s.providerName} ${s.url}`)), "collectSeeds");
  function collect() {
    const live = sortAndDedupeStreams(liveSlots.flatMap((slot) => slot.filter((s) => Boolean(s))));
    const fallback = sortAndDedupeStreams(fallbackSlots.flatMap((slot) => slot.filter((s) => Boolean(s))));
    if (!live.length) return fallback;
    const liveUrls = new Set(live.map((s) => s.url));
    return [...live, ...fallback.filter((s) => !liveUrls.has(s.url))];
  }
  __name(collect, "collect");
  const executeBatch = /* @__PURE__ */ __name((batch, phase, waveBudgetMs, onLive) => batch.map((provider, batchIdx) => {
    const providerIndex = allProviders.indexOf(provider);
    const idx = providerIndex >= 0 ? providerIndex : batchIdx;
    return withTimeout(
      Promise.resolve().then(async () => {
        if (options?.signal?.aborted) return;
        emit2({ phase, providerId: provider.id, providerName: provider.name, state: "connecting", message: `Connecting to ${provider.name}...` });
        const extracted = await provider.extract(type, cleanId, cleanSeason, cleanEpisode);
        if (options?.signal?.aborted || !Array.isArray(extracted) || !extracted.length) return;
        emit2({ phase, providerId: provider.id, providerName: provider.name, state: "checking", message: `Verifying ${provider.name} stream...` });
        let hadLive = false;
        extracted.forEach((stream, si) => {
          if (stream && isValidMediaUrl2(stream.url) && !NON_ENGLISH_NAME_REGEX2.test(`${stream.providerName} ${stream.url}`)) {
            fallbackSlots[idx][si] = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
          }
        });
        let edgeVariantBudget = 2;
        await Promise.all(
          extracted.map(async (stream, si) => {
            if (!stream || !isValidMediaUrl2(stream.url)) return;
            const deepCheck = !edge || edgeVariantBudget-- > 0;
            const verdict = await checkStreamAlive(stream, deepCheck);
            if (verdict === "live") {
              const stamped = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
              liveSlots[idx][si] = stamped;
              fallbackSlots[idx][si] = stamped;
              if (!hadLive) {
                hadLive = true;
                emit2({ phase, providerId: stream.provider, providerName: stream.providerName, state: "connected", message: `Connected to ${stream.providerName}` });
                onLive(provider);
              }
            } else if (verdict === "dead") {
              fallbackSlots[idx][si] = void 0;
            }
          })
        );
      }).catch(() => {
      }),
      Math.min(provider.timeout ?? PROVIDER_TIMEOUT, Math.max(5e3, waveBudgetMs)),
      void 0
    );
  }), "executeBatch");
  const runBatch = /* @__PURE__ */ __name(async (batch, phase, deadlineMs, graceMs, earlyDoneLive) => {
    if (!batch.length || options?.signal?.aborted) return;
    const liveIds = /* @__PURE__ */ new Set();
    let lastPartialAt = 0;
    let onHit = /* @__PURE__ */ __name(() => {
    }, "onHit");
    const tasks = executeBatch(batch, phase, deadlineMs, (prov) => {
      liveIds.add(prov.id);
      const now = Date.now();
      if (liveIds.size === 1 || now - lastPartialAt >= 600) {
        lastPartialAt = now;
        const partial = collectLiveOnly();
        if (partial.length) {
          try {
            options?.onPartialStreams?.(partial);
          } catch {
          }
        }
      }
      onHit();
    });
    await new Promise((resolve) => {
      let finished = false;
      let graceTimer = null;
      let hardTimer;
      const finish = /* @__PURE__ */ __name(() => {
        if (finished) return;
        finished = true;
        clearTimeout(hardTimer);
        if (graceTimer) clearTimeout(graceTimer);
        options?.signal?.removeEventListener("abort", finish);
        resolve();
      }, "finish");
      options?.signal?.addEventListener("abort", finish, { once: true });
      hardTimer = setTimeout(finish, deadlineMs);
      void Promise.all(tasks).then(finish);
      onHit = /* @__PURE__ */ __name(() => {
        if (finished) return;
        if (scoped) return finish();
        if (liveIds.size >= earlyDoneLive) return finish();
        if (!graceTimer) graceTimer = setTimeout(finish, graceMs);
      }, "onHit");
    });
  }, "runBatch");
  const firstTask = allProviders[0];
  emit2({
    phase: "pstream",
    providerId: firstTask.id,
    providerName: firstTask.name,
    state: "connecting",
    message: `Connecting to ${firstTask.name}...`
  });
  const runWaves = /* @__PURE__ */ __name(async () => {
    const wave1 = scoped ? allProviders : allProviders.filter((p) => FAST_WAVE1_IDS.has(p.id));
    const wave2 = scoped ? [] : allProviders.filter((p) => !FAST_WAVE1_IDS.has(p.id));
    if (wave1.length) {
      await runBatch(wave1, "pstream", Math.round((scoped ? 75e3 : 14e3) * edgeScale), scoped ? 3e3 : 3e3, scoped ? 1 : 3);
    }
    if (!scoped && collectLiveOnly().length < 8 && wave2.length && !options?.signal?.aborted) {
      emit2({ phase: "fallback", providerId: firstTask.id, providerName: firstTask.name, state: "connecting", message: "Searching deeper servers..." });
      await runBatch(wave2, "fallback", Math.round(2e4 * edgeScale), 1500, 6);
    }
    const livePrimary = collectLiveOnly();
    if (livePrimary.length) {
      try {
        options?.onPartialStreams?.(livePrimary);
      } catch {
      }
    }
  }, "runWaves");
  await runWaves();
  let seedStreams = collectSeeds();
  if (collectLiveOnly().length === 0 && !options?.signal?.aborted && !edge) {
    const firstAttemptSeeds = seedStreams;
    liveSlots.forEach((a) => a.length = 0);
    fallbackSlots.forEach((a) => a.length = 0);
    aliveCheckCache.clear();
    emit2({ phase: "fallback", providerId: firstTask.id, providerName: firstTask.name, state: "connecting", message: "Servers timed out \u2014 retrying scan..." });
    await runWaves();
    const retrySeeds = collectSeeds();
    if (collectLiveOnly().length > 0 || retrySeeds.length > firstAttemptSeeds.length) seedStreams = retrySeeds;
    else if (firstAttemptSeeds.length > 0) seedStreams = firstAttemptSeeds;
  }
  const streams = sortAndDedupeStreams(seedStreams);
  if (streams.length > 0) {
    storeCache(key, streams);
    if (providerScope === "all" && mode === "auto") storeCache(fullAutoKey, streams);
  }
  return streams;
}
function resolveProxyToken(token) {
  const entry = proxyTokens.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    proxyTokens.delete(token);
    return null;
  }
  return entry;
}
function mintProxyUrl(url, headers) {
  const params = new URLSearchParams({ url });
  if (headers && Object.keys(headers).length > 0) params.set("headers", JSON.stringify(headers));
  return `/api/movie-server/proxy?${params.toString()}`;
}
function toClientStreams(streams) {
  return (streams || []).map((s) => {
    const copy = { ...s };
    const headers = s.headers;
    delete copy.sourceProvider;
    delete copy.sourceProviderName;
    delete copy.headers;
    copy.url = mintProxyUrl(s.url, headers);
    return copy;
  });
}
function toClientProviders(providers) {
  return (providers || []).map((p) => ({ id: p.id, name: p.name }));
}
function parseProxyHeaders(raw) {
  if (!raw) return {};
  try {
    const h = JSON.parse(raw);
    return Object.fromEntries(
      Object.entries(h).filter(
        (entry) => (typeof entry[1] === "string" || entry[1] === null) && !BLOCKED_HEADERS.has(entry[0].toLowerCase())
      )
    );
  } catch {
    return {};
  }
}
function isDisallowedHost(hostname) {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h.endsWith(".local") || h.endsWith(".internal");
}
async function handleMovieStreamProxy(request) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges"
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const reqUrl = new URL(request.url);
  let targetUrl = (reqUrl.searchParams.get("url") || "").trim();
  let tokenHeaders;
  const tokenParam = reqUrl.searchParams.get("t");
  if (tokenParam) {
    const entry = resolveProxyToken(tokenParam);
    if (!entry) {
      return new Response(JSON.stringify({ error: "proxy token expired or unknown" }), {
        status: 410,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    targetUrl = entry.url;
    tokenHeaders = entry.headers;
  }
  if (!targetUrl) {
    return new Response(JSON.stringify({ error: "url required" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response(JSON.stringify({ error: "invalid url" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || isDisallowedHost(parsed.hostname)) {
    return new Response(JSON.stringify({ error: "unsupported or disallowed target" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
  const rawHeadersParam = reqUrl.searchParams.get("headers");
  const headers = upstreamHeaders(targetUrl, { ...parseProxyHeaders(rawHeadersParam), ...tokenHeaders || {} });
  const reqRange = request.headers.get("range");
  const rangeMatch = reqRange?.match(/^bytes=(\d+)-(\d*)$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), start + MAX_CHUNK - 1) : start + MAX_CHUNK - 1;
    headers.Range = `bytes=${start}-${end}`;
  } else if (reqRange) {
    headers.Range = reqRange;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28e3);
  let activeHeaders = headers;
  try {
    let r = null;
    const mediaOrigin = parsed.origin;
    const primaryIsMediaProfile = headers.Referer === mediaOrigin + "/" && headers.Origin === mediaOrigin;
    for (let attempt = 0; attempt < 3; attempt++) {
      const useHeaders = attempt === 2 ? { ...headers, Referer: mediaOrigin + "/", Origin: mediaOrigin } : headers;
      if (attempt === 2) {
        if (primaryIsMediaProfile) break;
        activeHeaders = useHeaders;
      }
      try {
        r = await fetch(targetUrl, { headers: useHeaders, redirect: "follow", signal: controller.signal });
      } catch (fetchErr) {
        if (attempt === 2 || controller.signal.aborted) throw fetchErr;
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      if (r.ok) break;
      const status = r.status;
      r.body?.cancel().catch(() => {
      });
      if (status === 401 || status === 403 || status === 407) {
        if (attempt < 2) {
          attempt = 1;
          continue;
        }
        break;
      }
      if (status === 429 || status === 502 || status === 503 || status === 504) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
        break;
      }
      break;
    }
    clearTimeout(timer);
    if (!r || !r.ok) return new Response(null, { status: r?.status || 502, headers: corsHeaders });
    const ct = r.headers.get("content-type") || "";
    const reader = r.body?.getReader();
    const first = reader ? await reader.read() : { done: true, value: void 0 };
    const head = first.value ? new TextDecoder().decode(first.value.subarray(0, 16)) : "";
    const isPlaylist = ct.includes("mpegurl") || head.trimStart().startsWith("#EXTM3U");
    if (isPlaylist) {
      const chunks = first.value ? [first.value] : [];
      if (reader) {
        for (let c = await reader.read(); !c.done; c = await reader.read()) {
          if (c.value) chunks.push(c.value);
        }
      }
      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const rawText = new TextDecoder().decode(merged);
      const hostToken = new URL(targetUrl).searchParams.get("token");
      const resolvedBase = r.url || targetUrl;
      const wrap = /* @__PURE__ */ __name((ref2) => {
        const abs = childUrl(ref2, resolvedBase, hostToken);
        const hdrs = { ...activeHeaders };
        delete hdrs.Range;
        return mintProxyUrl(abs, hdrs);
      }, "wrap");
      let firstEnglishAudioAssigned = false;
      const text = rawText.split(/\r?\n/).filter((line) => {
        const t = line.trim();
        if (isNonEnglishAudioLine(t)) return false;
        if (t.startsWith("#EXT-X-MEDIA:") && t.includes("TYPE=SUBTITLES")) {
          return !isNonEnglishAudioLine(t.replace("TYPE=SUBTITLES", "TYPE=AUDIO"));
        }
        return true;
      }).map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith("#EXT-X-MEDIA:") && trimmed.includes("TYPE=AUDIO")) {
          let updated = line;
          if (!firstEnglishAudioAssigned) {
            firstEnglishAudioAssigned = true;
            updated = updated.includes("DEFAULT=") ? updated.replace(/DEFAULT=(?:YES|NO)/g, "DEFAULT=YES") : updated + ",DEFAULT=YES";
            updated = updated.includes("AUTOSELECT=") ? updated.replace(/AUTOSELECT=(?:YES|NO)/g, "AUTOSELECT=YES") : updated + ",AUTOSELECT=YES";
          } else {
            updated = updated.replace(/DEFAULT=YES/g, "DEFAULT=NO");
            if (updated.includes("AUTOSELECT=NO")) {
              updated = updated.replace("AUTOSELECT=NO", "AUTOSELECT=YES");
            }
          }
          line = updated;
        }
        if (trimmed.startsWith("#")) {
          return line.replace(/URI="([^"]+)"/g, (_m, ref2) => {
            const resolved = childUrl(ref2, resolvedBase, hostToken);
            if (trimmed.includes("TYPE=SUBTITLES") && /\.srt(\?|$)/i.test(resolved)) {
              return `URI="/api/movie-server/caption?url=${encodeURIComponent(resolved)}"`;
            }
            return `URI="${wrap(ref2)}"`;
          });
        }
        return wrap(trimmed);
      }).join("\n");
      return new Response(text, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/vnd.apple.mpegurl",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    const outHeaders = new Headers(corsHeaders);
    for (const h of PASS_HEADERS) {
      const v = r.headers.get(h);
      if (v) outHeaders.set(h, v);
    }
    if (!ct) outHeaders.set("Content-Type", "application/octet-stream");
    if (first.done && !first.value) return new Response(null, { status: r.status, headers: outHeaders });
    const bodyStream = new ReadableStream({
      start(ctrl) {
        if (first.value) ctrl.enqueue(first.value);
        if (first.done) ctrl.close();
      },
      async pull(ctrl) {
        if (!reader) {
          ctrl.close();
          return;
        }
        try {
          const c = await reader.read();
          if (c.done) ctrl.close();
          else if (c.value) ctrl.enqueue(c.value);
        } catch (err) {
          try {
            ctrl.error(err);
          } catch {
          }
        }
      },
      cancel() {
        reader?.cancel().catch(() => {
        });
      }
    });
    return new Response(bodyStream, { status: r.status, headers: outHeaders });
  } catch (err) {
    clearTimeout(timer);
    return new Response(JSON.stringify({ error: err?.message || "Proxy error" }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
}
async function scrapeMovieCaptions(type, tmdbId, season, episode) {
  const cleanId = String(tmdbId).trim();
  const cacheKey = `${type}:${cleanId}:${season ?? ""}:${episode ?? ""}`;
  const hit = captionCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.captions;
  const imdbId = await resolveImdbIdFromTmdb(type, cleanId);
  if (!imdbId) return [];
  const target = type === "tv" ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${Number(season || 1)}:${Number(episode || 1)}.json` : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;
  let captions = [];
  try {
    const resp = await fetch(target, {
      headers: { "User-Agent": UA2, Accept: "application/json" },
      signal: AbortSignal.timeout(8e3)
    });
    if (resp.ok) {
      const data = await resp.json();
      const rawSubs = Array.isArray(data?.subtitles) ? data.subtitles : [];
      const seenUrls = /* @__PURE__ */ new Set();
      const filtered = rawSubs.filter((item) => {
        const url = typeof item?.url === "string" ? item.url.trim() : "";
        if (!/^https?:\/\//i.test(url)) return false;
        if (seenUrls.has(url)) return false;
        const fname = String(item?.subtitleFileName || item?.url || "").toLowerCase();
        if (/\.(sub|idx|sup|rar|zip|7z)(\?|$)/i.test(fname)) return false;
        seenUrls.add(url);
        return true;
      });
      const normalizeCode = /* @__PURE__ */ __name((c) => String(c || "und").trim().toLowerCase(), "normalizeCode");
      const isEnCode = /* @__PURE__ */ __name((c) => c === "eng" || c === "en", "isEnCode");
      const englishFiltered = filtered.filter((item) => {
        const code = normalizeCode(item.lang);
        return isEnCode(code) || code === "und" && /\benglish\b/i.test(String(item.subtitleFileName || ""));
      });
      const langCounts = /* @__PURE__ */ new Map();
      for (const item of englishFiltered) {
        const code = normalizeCode(item.lang);
        const baseName = isEnCode(code) ? "English" : SUB_LANG_LABELS[code] || code.toUpperCase();
        langCounts.set(baseName, (langCounts.get(baseName) || 0) + 1);
      }
      const seenPerLang = /* @__PURE__ */ new Map();
      captions = englishFiltered.map((item, idx) => {
        const code = normalizeCode(item.lang);
        const baseName = isEnCode(code) ? "English" : SUB_LANG_LABELS[code] || code.toUpperCase();
        const totalForLang = langCounts.get(baseName) || 1;
        const ordinal = (seenPerLang.get(baseName) || 0) + 1;
        seenPerLang.set(baseName, ordinal);
        const label = totalForLang > 1 ? `${baseName} #${ordinal}` : baseName;
        const releaseParts = [item.releaseFormat, item.releaseGroup].filter((x) => typeof x === "string" && x.trim());
        const release2 = releaseParts.join(" \xB7 ") || (typeof item.subtitleFileName === "string" ? item.subtitleFileName : void 0);
        return {
          id: String(item.id || `sub-${idx}`),
          url: String(item.url),
          label,
          lang: isEnCode(code) ? "en" : code,
          ...release2 ? { release: release2 } : {}
        };
      });
    }
  } catch {
  }
  captionCache.set(cacheKey, { at: Date.now(), captions });
  return captions;
}
function normalizeSrtTimestamp(raw) {
  const clean = raw.trim().replace(/\s+/g, "");
  const m = clean.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return clean;
  const hh = (m[1] ?? "00").padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  const ss = m[3].padStart(2, "0");
  const ms = (m[4] ?? "000").padEnd(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}
function convertSubtitleTextToVtt(rawText) {
  const clean = rawText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return "WEBVTT\n\n";
  if (/^WEBVTT\b/i.test(clean)) return clean + "\n";
  if (clean.includes("[Events]") && /^Dialogue:/m.test(clean)) {
    const cues = ["WEBVTT", ""];
    for (const line of clean.split("\n")) {
      if (!line.startsWith("Dialogue:")) continue;
      const parts = line.slice(9).split(",");
      if (parts.length < 10) continue;
      const start = normalizeSrtTimestamp(parts[1]);
      const end = normalizeSrtTimestamp(parts[2]);
      const text = parts.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/gi, "\n").replace(/\\n/gi, "\n").trim();
      if (text) cues.push(`${start} --> ${end}
${text}
`);
    }
    return cues.join("\n");
  }
  const blocks = clean.split(/\n{2,}/);
  const out = ["WEBVTT", ""];
  const timingRe = /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})(.*)$/;
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    let idx = 0;
    while (idx < lines.length && /^\d+$/.test(lines[idx].trim())) idx++;
    if (idx >= lines.length) continue;
    const match = lines[idx].trim().match(timingRe);
    if (!match) continue;
    const start = normalizeSrtTimestamp(match[1]);
    const end = normalizeSrtTimestamp(match[2]);
    const settings = match[3]?.trim() ? " " + match[3].trim() : "";
    const payload = lines.slice(idx + 1).join("\n").replace(/\{\\an?\d+\}/gi, "").replace(/<\/?(?:font|span)[^>]*>/gi, "").trim();
    if (!payload) continue;
    out.push(`${start} --> ${end}${settings}
${payload}
`);
  }
  return out.join("\n");
}
async function handleMovieCaptionProxy(request) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "*"
  };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  const reqUrl = new URL(request.url);
  const targetUrl = (reqUrl.searchParams.get("url") || "").trim();
  if (!targetUrl) {
    return new Response("WEBVTT\n\n", {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "text/vtt; charset=utf-8" }
    });
  }
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response("Invalid URL", { status: 400, headers: corsHeaders });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || isDisallowedHost(parsed.hostname)) {
    return new Response("Disallowed caption URL", { status: 400, headers: corsHeaders });
  }
  try {
    const upstream = await fetch(targetUrl, {
      headers: { "User-Agent": UA2, Accept: "*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(1e4)
    });
    if (!upstream.ok) {
      return new Response("Upstream subtitle error", { status: upstream.status, headers: corsHeaders });
    }
    const buf = new Uint8Array(await upstream.arrayBuffer());
    let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (text.includes("\uFFFD")) {
      try {
        text = new TextDecoder("windows-1252").decode(buf);
      } catch {
      }
    }
    const trimmed = text.trimStart();
    if (/^<!doctype/i.test(trimmed) || /^<html/i.test(trimmed)) {
      return new Response("Invalid subtitle response", { status: 502, headers: corsHeaders });
    }
    const vtt = convertSubtitleTextToVtt(text);
    return new Response(vtt, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/vtt; charset=utf-8",
        "Cache-Control": "public, max-age=86400"
      }
    });
  } catch (err) {
    return new Response(err?.message || "Caption fetch failed", { status: 502, headers: corsHeaders });
  }
}
var UA2, TMDB_DEFAULT_KEY, PROVIDER_TIMEOUT, CHECK_TIMEOUT, MIN_SEGMENT_BYTES, CACHE_TTL, CACHE_MAX, NON_ENGLISH_CODES2, NON_ENGLISH_NAME_REGEX2, isEdgeWorkerRuntime, numericTmdbCache, imdbIdCache, expectedRuntimeCache, imdbInflight, runtimeInflight, EXTRA_PROVIDERS, vixsrcTaskExtract, twoembedTaskExtract, streamCache, FAST_WAVE1_IDS, EDGE_LIGHT_PROVIDER_IDS, proxyTokens, BLOCKED_HEADERS, PASS_HEADERS, MAX_CHUNK, SUB_LANG_LABELS, captionCache;
var init_x8rrMoviesEngine = __esm({
  "src/server/x8rrMoviesEngine.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrExtractors();
    __name(childUrl, "childUrl");
    __name(upstreamHeaders, "upstreamHeaders");
    UA2 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
    TMDB_DEFAULT_KEY = "e378bd904d6b4952f9261f8f27882a9c";
    PROVIDER_TIMEOUT = 22e3;
    CHECK_TIMEOUT = 5e3;
    MIN_SEGMENT_BYTES = 512;
    CACHE_TTL = typeof globalThis.WebSocketPair !== "undefined" || typeof process === "undefined" ? 6 * 60 * 1e3 : 20 * 60 * 1e3;
    CACHE_MAX = 250;
    NON_ENGLISH_CODES2 = /* @__PURE__ */ new Set([
      "es",
      "spa",
      "fr",
      "fra",
      "fre",
      "de",
      "deu",
      "ger",
      "it",
      "ita",
      "pt",
      "por",
      "pob",
      "ru",
      "rus",
      "ar",
      "ara",
      "zh",
      "zho",
      "chi",
      "hi",
      "hin",
      "ja",
      "jpn",
      "ko",
      "kor",
      "nl",
      "nld",
      "dut",
      "pl",
      "pol",
      "tr",
      "tur",
      "vi",
      "vie",
      "sv",
      "swe",
      "no",
      "nor",
      "da",
      "dan",
      "fi",
      "fin",
      "el",
      "ell",
      "gre",
      "he",
      "heb",
      "th",
      "tha",
      "id",
      "ind",
      "uk",
      "ukr",
      "ro",
      "ron",
      "rum",
      "cs",
      "ces",
      "cze",
      "hu",
      "hun",
      "ta",
      "tam",
      "te",
      "tel",
      "ml",
      "mal",
      "kn",
      "kan",
      "bn",
      "ben",
      "mr",
      "mar",
      "pa",
      "pan",
      "ur",
      "urd",
      "fa",
      "fas",
      "per",
      "tl",
      "fil",
      "ms",
      "msa",
      "hr",
      "hrv",
      "bg",
      "bul",
      "sr",
      "srp",
      "sl",
      "slv",
      "et",
      "est"
    ]);
    NON_ENGLISH_NAME_REGEX2 = /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|vf|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|vost)\b/i;
    __name(isNonEnglishAudioLine, "isNonEnglishAudioLine");
    __name(isExplicitEnglishAudioLine, "isExplicitEnglishAudioLine");
    __name(getEnvVar, "getEnvVar");
    __name(isValidMediaUrl2, "isValidMediaUrl");
    isEdgeWorkerRuntime = /* @__PURE__ */ __name(() => typeof globalThis.WebSocketPair !== "undefined" || typeof process === "undefined", "isEdgeWorkerRuntime");
    numericTmdbCache = /* @__PURE__ */ new Map();
    imdbIdCache = /* @__PURE__ */ new Map();
    expectedRuntimeCache = /* @__PURE__ */ new Map();
    __name(tmdbKey, "tmdbKey");
    __name(resolveNumericTmdbId, "resolveNumericTmdbId");
    imdbInflight = /* @__PURE__ */ new Map();
    __name(resolveImdbIdFromTmdb, "resolveImdbIdFromTmdb");
    __name(resolveImdbIdFromTmdbUncached, "resolveImdbIdFromTmdbUncached");
    runtimeInflight = /* @__PURE__ */ new Map();
    __name(getExpectedRuntimeSecDeduped, "getExpectedRuntimeSecDeduped");
    __name(getExpectedRuntimeSecUncached, "getExpectedRuntimeSecUncached");
    __name(looksLikeMedia, "looksLikeMedia");
    __name(isAlive, "isAlive");
    __name(withTimeout, "withTimeout");
    EXTRA_PROVIDERS = /* @__PURE__ */ new Map();
    vixsrcTaskExtract = /* @__PURE__ */ __name(async (type, tmdbId, season, episode) => {
      const isTV = type !== "movie";
      const imdbId = await resolveImdbIdFromTmdb(type, tmdbId).catch(() => null);
      if (imdbId) {
        const byImdb = await vixsrcAttempt(imdbId, isTV, season, episode);
        if (byImdb.length) return byImdb;
      }
      return vixsrcAttempt(tmdbId, isTV, season, episode);
    }, "vixsrcTaskExtract");
    twoembedTaskExtract = /* @__PURE__ */ __name(async (type, tmdbId, season, episode) => {
      const isTV = type !== "movie";
      const imdbId = await resolveImdbIdFromTmdb(type, tmdbId).catch(() => null);
      if (imdbId) {
        const byImdb = await twoembedAttempt(imdbId, isTV, season, episode);
        if (byImdb.length) return byImdb;
      }
      return twoembedAttempt(tmdbId, isTV, season, episode);
    }, "twoembedTaskExtract");
    __name(getAllTasks, "getAllTasks");
    __name(getActiveProviders, "getActiveProviders");
    __name(listMovieProviders, "listMovieProviders");
    __name(listMovieProvidersAsync, "listMovieProvidersAsync");
    streamCache = /* @__PURE__ */ new Map();
    __name(storeCache, "storeCache");
    FAST_WAVE1_IDS = /* @__PURE__ */ new Set(["vidrock", "vidzee", "vixsrc", "vidprime"]);
    EDGE_LIGHT_PROVIDER_IDS = /* @__PURE__ */ new Set(["vidrock", "vidzee", "vidprime", "vixsrc", "twoembed", "vidspark"]);
    __name(sortAndDedupeStreams, "sortAndDedupeStreams");
    __name(scrapeMovieStreams, "scrapeMovieStreams");
    proxyTokens = /* @__PURE__ */ new Map();
    __name(resolveProxyToken, "resolveProxyToken");
    __name(mintProxyUrl, "mintProxyUrl");
    __name(toClientStreams, "toClientStreams");
    __name(toClientProviders, "toClientProviders");
    BLOCKED_HEADERS = /* @__PURE__ */ new Set(["host", "content-length", "connection", "range"]);
    PASS_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges"];
    MAX_CHUNK = 8 * 1024 * 1024;
    __name(parseProxyHeaders, "parseProxyHeaders");
    __name(isDisallowedHost, "isDisallowedHost");
    __name(handleMovieStreamProxy, "handleMovieStreamProxy");
    SUB_LANG_LABELS = {
      eng: "English",
      en: "English",
      spa: "Spanish",
      es: "Spanish",
      spl: "Spanish (Latin America)",
      fra: "French",
      fre: "French",
      fr: "French",
      deu: "German",
      ger: "German",
      de: "German",
      por: "Portuguese",
      pt: "Portuguese",
      pob: "Portuguese (Brazil)",
      ita: "Italian",
      it: "Italian",
      ara: "Arabic",
      ar: "Arabic",
      rus: "Russian",
      ru: "Russian",
      jpn: "Japanese",
      ja: "Japanese",
      kor: "Korean",
      ko: "Korean",
      chi: "Chinese",
      zho: "Chinese",
      zh: "Chinese",
      zht: "Chinese (Traditional)",
      zhs: "Chinese (Simplified)",
      hin: "Hindi",
      hi: "Hindi",
      tur: "Turkish",
      tr: "Turkish",
      nld: "Dutch",
      dut: "Dutch",
      nl: "Dutch",
      pol: "Polish",
      pl: "Polish",
      vie: "Vietnamese",
      vi: "Vietnamese",
      tha: "Thai",
      th: "Thai",
      ind: "Indonesian",
      id: "Indonesian",
      ukr: "Ukrainian",
      uk: "Ukrainian",
      heb: "Hebrew",
      he: "Hebrew",
      ell: "Greek",
      gre: "Greek",
      el: "Greek",
      ces: "Czech",
      cs: "Czech",
      hun: "Hungarian",
      hu: "Hungarian",
      fas: "Persian",
      per: "Persian",
      fa: "Persian",
      fil: "Filipino",
      tl: "Tagalog",
      tgl: "Tagalog"
    };
    captionCache = /* @__PURE__ */ new Map();
    __name(scrapeMovieCaptions, "scrapeMovieCaptions");
    __name(normalizeSrtTimestamp, "normalizeSrtTimestamp");
    __name(convertSubtitleTextToVtt, "convertSubtitleTextToVtt");
    __name(handleMovieCaptionProxy, "handleMovieCaptionProxy");
  }
});

// functions/api/movie-server/providers.ts
var providers_exports = {};
__export(providers_exports, {
  onRequest: () => onRequest9
});
async function onRequest9(context) {
  if (context?.request?.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS3 });
  }
  const providers = await listMovieProvidersAsync();
  return new Response(JSON.stringify({ providers: toClientProviders(providers) }), {
    status: 200,
    headers: CORS_HEADERS3
  });
}
var CORS_HEADERS3;
var init_providers = __esm({
  "functions/api/movie-server/providers.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    CORS_HEADERS3 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Content-Type": "application/json"
    };
    __name(onRequest9, "onRequest");
  }
});

// functions/api/movie-server/stream-events/[[path]].ts
var path_exports4 = {};
__export(path_exports4, {
  onRequest: () => onRequest10
});
async function onRequest10(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: SSE_HEADERS });
  }
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
  const url = new URL(request.url);
  const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/movie-server\/stream-events\/?/, "");
  const parts = rawPath.split("/").filter(Boolean);
  const isMovie = parts[0] === "movie" && Boolean(parts[1]);
  const isTv = parts[0] === "tv" && Boolean(parts[1]) && Boolean(parts[2]) && Boolean(parts[3]);
  if (!isMovie && !isTv) {
    return new Response(JSON.stringify({ error: "Invalid movie stream-events path" }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
  const bypassCache = url.searchParams.get("refresh") === "1";
  const requestedProvider = url.searchParams.get("provider") || url.searchParams.get("server") || void 0;
  const rawMode = (url.searchParams.get("mode") || "auto").trim().toLowerCase();
  const mode = rawMode === "pstream" || rawMode === "fallback" ? rawMode : "auto";
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  let closed = false;
  const writeChunk = /* @__PURE__ */ __name((text) => {
    if (closed) return;
    writer.write(encoder.encode(text)).catch(() => {
      closed = true;
    });
  }, "writeChunk");
  const sendEvent = /* @__PURE__ */ __name((event, payload) => {
    writeChunk(`event: ${event}
data: ${JSON.stringify(payload)}

`);
  }, "sendEvent");
  const closeStream = /* @__PURE__ */ __name(() => {
    if (closed) return;
    closed = true;
    writer.close().catch(() => {
    });
  }, "closeStream");
  const keepAlive = setInterval(() => {
    if (!closed) writeChunk(": ping\n\n");
  }, 12e3);
  void (async () => {
    try {
      let partialSent = false;
      const streams = await scrapeMovieStreams(
        isTv ? "tv" : "movie",
        decodeURIComponent(parts[1]),
        isTv ? decodeURIComponent(parts[2]) : void 0,
        isTv ? decodeURIComponent(parts[3]) : void 0,
        bypassCache,
        requestedProvider,
        {
          mode,
          signal: request.signal,
          onProgress: /* @__PURE__ */ __name((evt) => {
            sendEvent("status", evt);
          }, "onProgress"),
          onPartialStreams: /* @__PURE__ */ __name((partialStreams) => {
            if (partialStreams.length > 0) {
              partialSent = true;
              sendEvent("streams", { streams: toClientStreams(partialStreams), partial: true });
            }
          }, "onPartialStreams")
        }
      );
      sendEvent("done", { streams: toClientStreams(streams), partialSent, providers: toClientProviders(listMovieProviders()) });
    } catch {
      sendEvent("error", { error: "Stream resolution failed" });
    } finally {
      clearInterval(keepAlive);
      closeStream();
    }
  })();
  return new Response(readable, { status: 200, headers: SSE_HEADERS });
}
var SSE_HEADERS;
var init_path4 = __esm({
  "functions/api/movie-server/stream-events/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    SSE_HEADERS = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive"
    };
    __name(onRequest10, "onRequest");
  }
});

// functions/api/movie-server/stream/[[path]].ts
var path_exports5 = {};
__export(path_exports5, {
  onRequest: () => onRequest11
});
async function onRequest11(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS4 });
  }
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: CORS_HEADERS4 });
  }
  const url = new URL(request.url);
  const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/movie-server\/stream\/?/, "");
  const parts = rawPath.split("/").filter(Boolean);
  const bypassCache = url.searchParams.get("refresh") === "1";
  const requestedProvider = url.searchParams.get("provider") || url.searchParams.get("server") || void 0;
  const rawMode = (url.searchParams.get("mode") || "auto").trim().toLowerCase();
  const mode = rawMode === "pstream" || rawMode === "fallback" ? rawMode : "auto";
  try {
    if (parts[0] === "movie" && parts[1]) {
      const streams = await scrapeMovieStreams("movie", decodeURIComponent(parts[1]), void 0, void 0, bypassCache, requestedProvider, { mode });
      return new Response(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }), { status: 200, headers: CORS_HEADERS4 });
    }
    if (parts[0] === "tv" && parts[1] && parts[2] && parts[3]) {
      const streams = await scrapeMovieStreams(
        "tv",
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
        decodeURIComponent(parts[3]),
        bypassCache,
        requestedProvider,
        { mode }
      );
      return new Response(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }), { status: 200, headers: CORS_HEADERS4 });
    }
    return new Response(JSON.stringify({ error: "Invalid movie stream path" }), {
      status: 400,
      headers: CORS_HEADERS4
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Scrape failed" }), {
      status: 500,
      headers: CORS_HEADERS4
    });
  }
}
var CORS_HEADERS4;
var init_path5 = __esm({
  "functions/api/movie-server/stream/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    CORS_HEADERS4 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Content-Type": "application/json"
    };
    __name(onRequest11, "onRequest");
  }
});

// functions/api/movie-server/subtitles/[[path]].ts
var path_exports6 = {};
__export(path_exports6, {
  onRequest: () => onRequest12
});
async function onRequest12(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS5 });
  }
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: CORS_HEADERS5 });
  }
  const url = new URL(request.url);
  const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/movie-server\/subtitles\/?/, "");
  const parts = rawPath.split("/").filter(Boolean);
  try {
    if (parts[0] === "movie" && parts[1]) {
      const captions = await scrapeMovieCaptions("movie", decodeURIComponent(parts[1]));
      return new Response(JSON.stringify({ captions }), { status: 200, headers: CORS_HEADERS5 });
    }
    if (parts[0] === "tv" && parts[1] && parts[2] && parts[3]) {
      const captions = await scrapeMovieCaptions(
        "tv",
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
        decodeURIComponent(parts[3])
      );
      return new Response(JSON.stringify({ captions }), { status: 200, headers: CORS_HEADERS5 });
    }
    return new Response(JSON.stringify({ error: "Invalid subtitles path" }), {
      status: 400,
      headers: CORS_HEADERS5
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Subtitles lookup failed" }), {
      status: 500,
      headers: CORS_HEADERS5
    });
  }
}
var CORS_HEADERS5;
var init_path6 = __esm({
  "functions/api/movie-server/subtitles/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    CORS_HEADERS5 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Content-Type": "application/json"
    };
    __name(onRequest12, "onRequest");
  }
});

// functions/api/movie-server/caption.ts
var caption_exports = {};
__export(caption_exports, {
  onRequest: () => onRequest13
});
async function onRequest13(context) {
  return handleMovieCaptionProxy(context.request);
}
var init_caption = __esm({
  "functions/api/movie-server/caption.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    __name(onRequest13, "onRequest");
  }
});

// functions/api/movie-server/proxy.ts
var proxy_exports = {};
__export(proxy_exports, {
  onRequest: () => onRequest14
});
async function onRequest14(context) {
  return handleMovieStreamProxy(context.request);
}
var init_proxy = __esm({
  "functions/api/movie-server/proxy.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMoviesEngine();
    __name(onRequest14, "onRequest");
  }
});

// src/server/musicFallbackResolver.ts
function isBogusArtistName(raw) {
  const s = String(raw || "").trim();
  if (!s) return true;
  const low = s.toLowerCase();
  if (low === "unknown" || low === "unknown artist" || low === "various artists" || low === "artist" || low === "soundcloud artist" || low === "youtube" || low === "song" || low === "video" || low === "single" || low === "ep") {
    return true;
  }
  if (/^\d+(?:[.,]\d+)?\s*[kmb]?\s*views?$/i.test(s)) return true;
  if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}$/i.test(s)) {
    return true;
  }
  if (/^\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago$/i.test(s)) return true;
  if (/^\d{4}$/.test(s)) return true;
  if (/^\d+:\d{2}(?::\d{2})?$/.test(s)) return true;
  return false;
}
function normText(s) {
  return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").toLowerCase().replace(/\([^)]*(feat|ft|featuring|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric|original|dirty|album|single|radio|studio|uncensored|unreleased|hq|hd|full|track)[^)]*\)/gi, " ").replace(/\[[^\]]*\]/g, " ").replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, " ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function scoreAudioCandidate(cTitle, cArtist, cDurSec, wTitle, wArtist, wDurSec) {
  const ct = normText(cTitle);
  const wt = normText(wTitle);
  const caClean = isBogusArtistName(cArtist) ? "" : cArtist;
  const waClean = isBogusArtistName(wArtist) ? "" : wArtist;
  const ca = normText(caClean);
  const wa = normText(waClean);
  if (!ct || !wt) return 0;
  let ctStripped = ct;
  if (wa && ct.startsWith(`${wa} `)) {
    ctStripped = ct.slice(wa.length).trim();
  }
  let titleScore = 0;
  if (ct === wt || ctStripped === wt) titleScore = 60;
  else if (ctStripped.includes(wt) || wt.includes(ctStripped) || ct.includes(wt) || wt.includes(ct)) titleScore = 44;
  else {
    const wWords = wt.split(" ").filter((w) => w.length > 1);
    const hits = wWords.filter((w) => ct.includes(w)).length;
    if (wWords.length > 0 && hits > 0) {
      titleScore = Math.round(hits / wWords.length * 34);
    }
  }
  if (titleScore < 20) return 0;
  let score = titleScore;
  if (wa && ca) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) {
      score += 40;
    } else {
      const aWords = wa.split(" ").filter((w) => w.length > 1);
      const caHits = aWords.filter((w) => ca.includes(w)).length;
      if (aWords.length > 0 && caHits > 0) {
        score += Math.round(caHits / aWords.length * 28);
      } else if (ct.includes(wa)) {
        score += 18;
      } else {
        return 0;
      }
    }
  } else if (wa && !ca && titleScore >= 40) {
    score += ct.includes(wa) ? 24 : 8;
  } else if (!wa && titleScore >= 40) {
    score += 12;
  }
  const cLow = `${cTitle} ${cArtist}`.toLowerCase();
  const wLow = `${wTitle} ${wArtist}`.toLowerCase();
  for (const tag of [
    "karaoke",
    "tribute",
    "cover",
    "8d audio",
    "3d audio",
    "slowed",
    "reverb",
    "sped up",
    "sped-up",
    "speed up",
    "nightcore",
    "instrumental",
    "ringtone",
    "remix",
    "mashup",
    "megamix",
    "bass boosted",
    "bassboost",
    "acapella",
    "a cappella",
    "remake",
    "bootleg",
    "rework",
    "1 hour",
    "10 hours",
    "type beat",
    "reaction",
    "parody",
    "end credit",
    "end credits",
    "credits",
    "pilot",
    "lofi",
    "lo-fi",
    "8-bit",
    "8bit",
    "piano version",
    "acoustic version",
    "unplugged",
    "orchestral",
    "chipmunk",
    "pitched",
    "ai cover",
    "fortnite",
    "by mr.",
    "mr. programmer"
  ]) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 180;
  }
  if (!wLow.includes("edit") && !wLow.includes("extended") && (/\((?!\s*(?:radio|clean|album|single|explicit|original)\b)[^)]*\bedit\b[^)]*\)/i.test(cLow) || /\b(?:club|extended|dj|vip|hype|bootleg)\s+edit\b/i.test(cLow) || /\bextended\s+(?:mix|version)\b/i.test(cLow))) {
    score -= 180;
  }
  for (const tag of ["official video", "music video", "lyric video", "lyrics video", "live at", "concert", "soundtrack"]) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 28;
  }
  const wtWords = new Set(wt.split(" ").filter((w) => w.length > 1));
  const waWords = new Set(wa.split(" ").filter((w) => w.length > 1));
  const extraTitleWords = ct.split(" ").filter((w) => w.length > 2 && !wtWords.has(w) && !waWords.has(w));
  if (extraTitleWords.length > 0) {
    score -= Math.min(45, extraTitleWords.length * 10);
  }
  if ((cTitle.toLowerCase().includes("official audio") || cArtist.toLowerCase().endsWith("- topic")) && titleScore >= 34) {
    score += 18;
  }
  if (wDurSec && wDurSec > 15 && cDurSec > 15) {
    const diff = Math.abs(cDurSec - wDurSec);
    const ratio = diff / Math.max(15, wDurSec);
    if (diff <= 3 && ratio <= 0.1) score += 24;
    else if (diff <= 8 && ratio <= 0.16) score += 12;
    else if (ratio > 0.35 || diff > 105) score -= 90;
    else if (ratio > 0.2 || diff > 25) score -= 20;
    else score -= 10;
  }
  return score;
}
async function verifyAudioStreamUrl(streamUrl, referer) {
  if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) return false;
  try {
    const headers = {
      Range: "bytes=0-63",
      "User-Agent": UA3,
      Accept: "*/*"
    };
    if (referer) headers["Referer"] = referer;
    const res = await fetch(streamUrl, {
      method: "GET",
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(2800)
    });
    if (res.status !== 200 && res.status !== 206) {
      try {
        await res.body?.cancel();
      } catch {
      }
      return false;
    }
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    try {
      await res.body?.cancel();
    } catch {
    }
    if (ct.includes("text/html") || ct.includes("application/json") || ct.includes("text/plain")) {
      return false;
    }
    return ct.startsWith("audio/") || ct.startsWith("video/") || ct.includes("mpegurl") || ct === "application/octet-stream" || ct === "";
  } catch {
    return false;
  }
}
async function getSoundCloudClientId(forceRefresh = false) {
  if (!forceRefresh && cachedScClientId && cachedScClientId.expiresAt > Date.now()) {
    return cachedScClientId.id;
  }
  if (forceRefresh) {
    cachedScClientId = null;
  }
  for (const pageUrl of ["https://soundcloud.com/discover", "https://soundcloud.com/"]) {
    try {
      const pageRes = await fetch(pageUrl, {
        headers: { "User-Agent": UA3, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(4500)
      });
      if (!pageRes.ok) continue;
      const html = await pageRes.text();
      const inlineMatch = html.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
      if (inlineMatch?.[1]) {
        cachedScClientId = { id: inlineMatch[1], expiresAt: Date.now() + 60 * 6e4 };
        return inlineMatch[1];
      }
      const assetUrls = Array.from(
        html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"'\s>]+\.js/g),
        (m) => m[0]
      ).slice(-8);
      for (const jsUrl of assetUrls.reverse()) {
        try {
          const jsRes = await fetch(jsUrl, {
            headers: { "User-Agent": UA3 },
            signal: AbortSignal.timeout(3500)
          });
          if (!jsRes.ok) continue;
          const js = await jsRes.text();
          const match = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
          if (match?.[1]) {
            cachedScClientId = { id: match[1], expiresAt: Date.now() + 60 * 6e4 };
            return match[1];
          }
        } catch {
        }
      }
    } catch {
    }
  }
  return null;
}
async function resolveTranscodings(tr, clientId) {
  const transcodings = Array.isArray(tr?.media?.transcodings) ? tr.media.transcodings : [];
  if (transcodings.length === 0 || tr?.policy === "BLOCK") return null;
  const tDur = Number(tr.full_duration || tr.duration || 0) / 1e3;
  const matchedDuration = tDur > 0 ? Math.round(tDur) : void 0;
  const nonSnippedProg = transcodings.filter(
    (t) => t?.format?.protocol === "progressive" && t?.url && !t?.snipped
  );
  const nonSnippedHls = transcodings.filter(
    (t) => t?.format?.protocol === "hls" && t?.url && !t?.snipped && !String(t?.preset || "").includes("cbc") && !String(t?.url || "").includes("cbc-encrypted")
  ).sort((a, b) => {
    const aOpus = /opus/i.test(`${a?.preset || ""} ${a?.format?.mime_type || ""} ${a?.url || ""}`) ? 1 : 0;
    const bOpus = /opus/i.test(`${b?.preset || ""} ${b?.format?.mime_type || ""} ${b?.url || ""}`) ? 1 : 0;
    return aOpus - bOpus;
  });
  const ordered = [...nonSnippedProg, ...nonSnippedHls];
  for (const tc of ordered) {
    try {
      const resolveUrl = `${tc.url}${tc.url.includes("?") ? "&" : "?"}client_id=${encodeURIComponent(clientId)}`;
      const resolveRes = await fetch(resolveUrl, {
        headers: { "User-Agent": UA3, Accept: "application/json", Referer: "https://soundcloud.com/" },
        signal: AbortSignal.timeout(3500)
      });
      if (!resolveRes.ok) continue;
      const resolved = await resolveRes.json();
      if (!resolved?.url || !resolved.url.startsWith("http")) continue;
      if (tc.format?.protocol === "progressive") {
        const verified = await verifyAudioStreamUrl(resolved.url, "https://soundcloud.com/");
        if (!verified) continue;
        return { url: resolved.url, contentType: "audio/mpeg", isHls: false, matchedDuration };
      }
      const m3u8Res = await fetch(resolved.url, {
        headers: { "User-Agent": UA3, Referer: "https://soundcloud.com/" },
        signal: AbortSignal.timeout(3500)
      });
      if (!m3u8Res.ok) continue;
      const body = await m3u8Res.text();
      if (!body.includes("#EXTM3U") || body.includes("SAMPLE-AES") || body.includes("skd://")) continue;
      return { url: resolved.url, contentType: "application/vnd.apple.mpegurl", isHls: true, matchedDuration };
    } catch {
    }
  }
  return null;
}
async function searchSoundCloudTracks(query, limit = 16) {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return [];
    try {
      const res = await fetch(
        `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(cleanQ)}&client_id=${encodeURIComponent(clientId)}&limit=${Math.min(50, Math.max(25, limit * 3))}`,
        {
          headers: { "User-Agent": UA3, Accept: "application/json", Referer: "https://soundcloud.com/" },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (res.status === 401 || res.status === 403) {
        if (attempt === 0) continue;
        return [];
      }
      if (!res.ok) return [];
      const data = await res.json();
      const items = Array.isArray(data?.collection) ? data.collection : [];
      const mapped = [];
      for (const tr of items) {
        if (!tr?.id || tr?.policy === "BLOCK") continue;
        const transcodings = Array.isArray(tr?.media?.transcodings) ? tr.media.transcodings : [];
        const hasPlayableNonSnipped = transcodings.some(
          (t) => t?.url && !t?.snipped && (t?.format?.protocol === "progressive" || t?.format?.protocol === "hls" && !String(t?.preset || "").includes("cbc") && !String(t?.url || "").includes("cbc-encrypted"))
        );
        if (!hasPlayableNonSnipped) continue;
        const durSec = Math.round(Number(tr.full_duration || tr.duration || 0) / 1e3);
        if (durSec > 0 && durSec < 22) continue;
        const rawArt = typeof tr.artwork_url === "string" ? tr.artwork_url : typeof tr.user?.avatar_url === "string" ? tr.user.avatar_url : null;
        const cover = rawArt ? rawArt.replace("-large.", "-t500x500.") : null;
        const artist = String(
          tr.publisher_metadata?.artist || tr.user?.username || "SoundCloud Artist"
        ).trim();
        mapped.push({
          scId: String(tr.id),
          id: `sc:${tr.id}`,
          title: String(tr.title || "Untitled").trim(),
          artist,
          uploader: tr.user?.username ? String(tr.user.username) : void 0,
          duration: durSec,
          cover,
          permalinkUrl: typeof tr.permalink_url === "string" ? tr.permalink_url : void 0,
          playbackCount: Number(tr.playback_count || 0)
        });
        if (mapped.length >= limit) break;
      }
      return mapped;
    } catch {
      return [];
    }
  }
  return [];
}
async function resolveSoundCloudTrackById(scId) {
  const cleanId = String(scId || "").replace(/^sc:/, "").trim();
  if (!/^\d+$/.test(cleanId)) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return null;
    try {
      const res = await fetch(
        `https://api-v2.soundcloud.com/tracks/${cleanId}?client_id=${encodeURIComponent(clientId)}`,
        {
          headers: { "User-Agent": UA3, Accept: "application/json", Referer: "https://soundcloud.com/" },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (res.status === 401 || res.status === 403) {
        if (attempt === 0) continue;
        return null;
      }
      if (!res.ok) return null;
      const tr = await res.json();
      return await resolveTranscodings(tr, clientId);
    } catch {
      return null;
    }
  }
  return null;
}
function cleanQueryTitle(rawTitle) {
  return String(rawTitle || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/\s*\((?:feat\.?|ft\.?|featuring|with)\s+[^)]+\)/gi, "").replace(/\s*\[(?:explicit|clean|remastered|deluxe|bonus track)\]/gi, "").replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, "").replace(/\s+/g, " ").trim();
}
async function searchSaavnTracks(query, limit = 15) {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const endpoints = [
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(cleanQ)}&limit=${Math.min(25, Math.max(8, limit))}`,
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(cleanQ)}&limit=${Math.min(25, Math.max(8, limit))}`
  ];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { "User-Agent": UA3, Accept: "application/json" },
        signal: AbortSignal.timeout(3400)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const results = Array.isArray(data?.data?.results) ? data.data.results : [];
      if (!results.length) continue;
      const out = [];
      for (const item of results) {
        const title2 = String(item?.name || item?.title || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").trim();
        const artist = String(
          item?.primaryArtists || item?.artists?.primary?.map((a) => a?.name).join(", ") || ""
        ).replace(/&amp;/g, "&").trim();
        if (!title2) continue;
        const images = Array.isArray(item?.image) ? item.image : [];
        const rawArt = String(images[images.length - 1]?.link || images[images.length - 1]?.url || "").replace(/^http:\/\//i, "https://");
        const albumTitle = String(item?.album?.name || "").replace(/&amp;/g, "&").trim();
        out.push({
          id: `saavn:${item.id || `${artist}:${title2}`.slice(0, 40)}`,
          title: title2,
          artist: artist || "Music Artist",
          artists: [{ name: artist || "Music Artist" }],
          album: albumTitle ? { title: albumTitle, cover: rawArt || null } : void 0,
          duration: Number(item?.duration || 0),
          explicit: item?.explicitContent === 1 || item?.explicitContent === "1" || item?.explicitContent === true,
          cover: rawArt || null,
          source: "ytm"
        });
        if (out.length >= limit) break;
      }
      if (out.length > 0) return out;
    } catch {
    }
  }
  return [];
}
async function searchItunesTracks(query, limit = 15) {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=music&entity=song&limit=${Math.min(25, Math.max(8, limit))}&explicit=Yes`,
      {
        headers: { "User-Agent": UA3, Accept: "application/json" },
        signal: AbortSignal.timeout(3400)
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const out = [];
    for (const item of results) {
      const title2 = String(item?.trackName || "").trim();
      const artist = String(item?.artistName || "").trim();
      if (!title2 || !artist) continue;
      const rawArt = String(item?.artworkUrl100 || item?.artworkUrl60 || "").replace(/100x100bb/i, "512x512bb").replace(/60x60bb/i, "512x512bb");
      out.push({
        id: `itm:${item.trackId || `${artist}:${title2}`.slice(0, 40)}`,
        title: title2,
        artist,
        artists: [{ name: artist }],
        album: item?.collectionName ? { title: String(item.collectionName), cover: rawArt || null } : void 0,
        duration: item?.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1e3) : 0,
        explicit: item?.trackExplicitness === "explicit",
        cover: rawArt || null,
        source: "ytm"
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}
async function resolvePipedAudioStream(videoId) {
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
  const instances = [
    "https://pipedapi.kavin.rocks",
    "https://api.piped.private.coffee",
    "https://pipedapi.tokhmi.xyz",
    "https://pipedapi.adminforge.de",
    "https://pipedapi.darkness.services"
  ];
  const tryOne = /* @__PURE__ */ __name(async (base) => {
    const res = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, {
      headers: { "User-Agent": UA3, Accept: "application/json" },
      signal: AbortSignal.timeout(3200)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.error) throw new Error(data.error);
    const audioStreams = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
    const ordered = [
      ...audioStreams.filter((a) => a?.url && /m4a|mp4/i.test(String(a?.format || a?.mimeType || ""))),
      ...audioStreams.filter((a) => a?.url)
    ];
    for (const s of ordered.slice(0, 3)) {
      const ok = await verifyAudioStreamUrl(String(s.url));
      if (ok) {
        return {
          url: String(s.url),
          contentType: String(s.mimeType || "audio/mp4").split(";")[0].trim()
        };
      }
    }
    throw new Error("No playable Piped audio stream");
  }, "tryOne");
  try {
    return await Promise.any(instances.map(tryOne));
  } catch {
    return null;
  }
}
async function resolveSaavnAudio(title2, artist, durationSec) {
  const cleanT = cleanQueryTitle(title2) || title2.trim();
  const cleanArtist = isBogusArtistName(artist) ? "" : artist;
  const firstArtist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q = firstArtist ? `${cleanT} ${firstArtist}` : cleanT;
  if (!q.trim()) return null;
  const endpoints = [
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=12`,
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(q)}&limit=12`
  ];
  const wantsClean = /\b(?:clean|radio edit|edited)\b/i.test(title2);
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { "User-Agent": UA3, Accept: "application/json" },
        signal: AbortSignal.timeout(3400)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const results = Array.isArray(data?.data?.results) ? data.data.results : [];
      if (results.length === 0) continue;
      const scoredAll = results.map((item) => {
        const itemTitle = String(item?.name || item?.title || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");
        const itemArtist = String(item?.primaryArtists || item?.artists?.primary?.map((a) => a?.name).join(", ") || "");
        const itemDur = Number(item?.duration || 0);
        let sc = scoreAudioCandidate(itemTitle, itemArtist, itemDur, cleanT, firstArtist, durationSec);
        const isExplicit = item?.explicitContent === 1 || item?.explicitContent === "1" || item?.explicitContent === true;
        if (!wantsClean) {
          if (isExplicit) sc += 14;
        } else if (!isExplicit) {
          sc += 10;
        }
        const dlList = Array.isArray(item?.downloadUrl) ? item.downloadUrl : [];
        const best = dlList.find((d) => d?.quality === "320kbps" && (d?.link || d?.url)) || dlList.find((d) => d?.quality === "160kbps" && (d?.link || d?.url)) || dlList[dlList.length - 1];
        const alt = dlList.find((d) => d?.quality === "160kbps" && (d?.link || d?.url)) || dlList.find((d) => d?.quality === "96kbps" && (d?.link || d?.url));
        const rawUrl = String(best?.link || best?.url || "").replace(/^http:\/\//i, "https://");
        const altUrl = String(alt?.link || alt?.url || "").replace(/^http:\/\//i, "https://");
        const qualityLabel = String(best?.quality || "320kbps");
        return { itemDur, sc, rawUrl, altUrl, qualityLabel };
      }).filter((x) => x.rawUrl && x.rawUrl.startsWith("http") && !(x.itemDur > 0 && x.itemDur < 15)).sort((a, b) => b.sc - a.sc);
      const strictRanked = scoredAll.filter((x) => {
        if (durationSec && durationSec > 15 && x.itemDur > 0) {
          const diff = Math.abs(x.itemDur - durationSec);
          if (diff > Math.max(15, durationSec * 0.16)) return false;
        }
        return x.sc >= 66;
      });
      const relaxedRanked = strictRanked.length > 0 ? strictRanked : scoredAll.filter((x) => {
        if (durationSec && durationSec > 20 && x.itemDur > 25) {
          const diff = Math.abs(x.itemDur - durationSec);
          if (diff > Math.max(105, durationSec * 0.38)) return false;
        }
        return x.sc >= 64;
      });
      for (const candidate of relaxedRanked.slice(0, 5)) {
        if (await verifyAudioStreamUrl(candidate.rawUrl)) {
          return {
            url: candidate.rawUrl,
            contentType: "audio/mp4",
            isHls: false,
            matchedDuration: candidate.itemDur > 0 ? Math.round(candidate.itemDur) : void 0,
            bitrate: `${candidate.qualityLabel} AAC`,
            score: candidate.sc
          };
        }
        if (candidate.altUrl && candidate.altUrl !== candidate.rawUrl && await verifyAudioStreamUrl(candidate.altUrl)) {
          return {
            url: candidate.altUrl,
            contentType: "audio/mp4",
            isHls: false,
            matchedDuration: candidate.itemDur > 0 ? Math.round(candidate.itemDur) : void 0,
            bitrate: "160kbps AAC",
            score: candidate.sc
          };
        }
      }
    } catch {
    }
  }
  return null;
}
async function resolveSoundCloudAudio(title2, artist, durationSec) {
  const cleanT = cleanQueryTitle(title2) || title2.trim();
  const cleanArtist = isBogusArtistName(artist) ? "" : artist;
  const firstArtist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q1 = firstArtist ? `${firstArtist} ${cleanT}` : cleanT;
  const q2 = firstArtist ? `${cleanT} ${firstArtist}` : "";
  if (!q1.trim()) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return null;
    try {
      const queries = q2 && q2 !== q1 ? [q1, q2] : [q1];
      const responses = await Promise.all(
        queries.map(
          (q) => fetch(
            `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(clientId)}&limit=35`,
            {
              headers: { "User-Agent": UA3, Accept: "application/json", Referer: "https://soundcloud.com/" },
              signal: AbortSignal.timeout(3800)
            }
          ).catch(() => null)
        )
      );
      if (responses.some((r) => r && (r.status === 401 || r.status === 403))) {
        if (attempt === 0) continue;
        return null;
      }
      const items = [];
      const seenTrackIds = /* @__PURE__ */ new Set();
      for (const res of responses) {
        if (!res || !res.ok) continue;
        const data = await res.json().catch(() => null);
        for (const tr of Array.isArray(data?.collection) ? data.collection : []) {
          if (tr?.id && !seenTrackIds.has(tr.id)) {
            seenTrackIds.add(tr.id);
            items.push(tr);
          }
        }
      }
      if (items.length === 0) return null;
      const scoredAll = items.filter((tr) => {
        if (!tr?.media?.transcodings?.length || tr?.policy === "BLOCK") return false;
        return tr.media.transcodings.some(
          (t) => t?.url && !t?.snipped && (t?.format?.protocol === "progressive" || t?.format?.protocol === "hls" && !String(t?.preset || "").includes("cbc") && !String(t?.url || "").includes("cbc-encrypted"))
        );
      }).map((tr) => {
        const tDur = Number(tr.full_duration || tr.duration || 0) / 1e3;
        const trArtist = String(tr?.publisher_metadata?.artist || tr?.user?.username || "");
        const sc = scoreAudioCandidate(String(tr?.title || ""), trArtist, tDur, cleanT, firstArtist, durationSec);
        const plays = Number(tr?.playback_count || 0);
        const hasProg = tr.media.transcodings.some(
          (t) => t?.format?.protocol === "progressive" && t?.url && !t?.snipped
        );
        const rankScore = sc + (plays > 0 ? Math.min(12, Math.log10(plays + 1) * 1.8) : 0) + (hasProg ? 4 : 0);
        return { tr, sc, rankScore, tDur };
      }).filter((x) => !(x.tDur > 0 && x.tDur < 22)).sort((a, b) => b.rankScore - a.rankScore);
      const strictRanked = scoredAll.filter((x) => {
        if (durationSec && durationSec > 15 && x.tDur > 0) {
          const diff = Math.abs(x.tDur - durationSec);
          if (diff > Math.max(15, durationSec * 0.16)) return false;
        }
        return x.sc >= 68;
      });
      const relaxedRanked = strictRanked.length > 0 ? strictRanked : scoredAll.filter((x) => {
        if (durationSec && durationSec > 20 && x.tDur > 25) {
          const diff = Math.abs(x.tDur - durationSec);
          if (diff > Math.max(105, durationSec * 0.38)) return false;
        }
        return x.sc >= 60;
      });
      for (const { tr, sc } of relaxedRanked.slice(0, 4)) {
        const resolved = await resolveTranscodings(tr, clientId);
        if (resolved) return { ...resolved, score: sc };
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}
async function resolveDirectAudioCandidates(params) {
  const candidates = [];
  if (params.scId) {
    const exactSc = await resolveSoundCloudTrackById(params.scId).catch(() => null);
    if (exactSc?.url) {
      candidates.push({
        url: exactSc.url,
        contentType: exactSc.contentType,
        source: "soundcloud",
        isHls: exactSc.isHls,
        bitrate: exactSc.isHls ? "SoundCloud HLS" : "SoundCloud MP3",
        matchedDuration: exactSc.matchedDuration,
        score: 200
      });
    }
  }
  if (params.title) {
    const [saavnRes, scRes] = await Promise.all([
      resolveSaavnAudio(params.title, params.artist || "", params.duration).catch(() => null),
      resolveSoundCloudAudio(params.title, params.artist || "", params.duration).catch(() => null)
    ]);
    const list = [];
    if (saavnRes?.url) {
      list.push({
        url: saavnRes.url,
        contentType: saavnRes.contentType,
        source: "direct",
        isHls: false,
        bitrate: saavnRes.bitrate,
        matchedDuration: saavnRes.matchedDuration,
        score: saavnRes.score
      });
    }
    if (scRes?.url) {
      const progBonus = scRes.isHls ? 0 : 8;
      list.push({
        url: scRes.url,
        contentType: scRes.contentType,
        source: "soundcloud",
        isHls: scRes.isHls,
        bitrate: scRes.isHls ? "SoundCloud HLS" : "SoundCloud MP3",
        matchedDuration: scRes.matchedDuration,
        score: (scRes.score || 80) + progBonus
      });
    }
    list.sort((a, b) => {
      if (a.isHls !== b.isHls && Math.abs(a.score - b.score) <= 20) {
        return a.isHls ? 1 : -1;
      }
      return b.score - a.score;
    });
    for (const item of list) {
      if (!candidates.some((c) => c.url === item.url)) {
        candidates.push(item);
      }
    }
  }
  return candidates;
}
async function resolveNonYoutubeFallbackAudio(params) {
  const candidates = await resolveDirectAudioCandidates(params);
  if (candidates.length === 0) return null;
  const primary = candidates[0];
  const fallbackStreams = candidates.slice(1).map((c) => ({
    url: `/api/music/stream?u=${encodeURIComponent(c.url)}&ct=${encodeURIComponent(c.contentType || "audio/mp4")}`,
    isHls: c.isHls,
    source: c.source,
    matchedDuration: c.matchedDuration
  }));
  return {
    streamUrl: `/api/music/stream?u=${encodeURIComponent(primary.url)}&ct=${encodeURIComponent(primary.contentType || "audio/mp4")}`,
    source: primary.source,
    isHls: primary.isHls,
    bitrate: primary.bitrate,
    matchedDuration: primary.matchedDuration,
    contentType: primary.contentType,
    fallbackStreams
  };
}
function rewriteAudioHlsPlaylist(m3u8Text, baseUrl) {
  const resolveAbs = /* @__PURE__ */ __name((raw) => {
    try {
      return new URL(raw, baseUrl).href;
    } catch {
      return raw;
    }
  }, "resolveAbs");
  return m3u8Text.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith("#")) {
      return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
        const abs2 = resolveAbs(uri);
        return `URI="/api/music/stream?u=${encodeURIComponent(abs2)}"`;
      });
    }
    const abs = resolveAbs(trimmed);
    return `/api/music/stream?u=${encodeURIComponent(abs)}`;
  }).join("\n");
}
function isCobaltTunnelUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return /\/tunnel\/?$/i.test(u.pathname) || /\/tunnel\//i.test(u.pathname);
  } catch {
    return /\/tunnel(?:\?|$)/i.test(String(rawUrl || ""));
  }
}
function getPrivateCobaltInstances(env2) {
  const rawUrl = env2?.COBALT_API_URL || (typeof process !== "undefined" ? process.env?.COBALT_API_URL : void 0);
  if (!rawUrl) return [];
  return rawUrl.split(",").map((s) => s.trim().replace(/\/+(?:api\/json)?\/?$/i, "")).filter((s) => /^https?:\/\//i.test(s));
}
function hasPrivateCobaltConfigured(env2) {
  return getPrivateCobaltInstances(env2).length > 0;
}
async function verifyCobaltMediaUrl(streamUrl) {
  try {
    const res = await fetch(streamUrl, {
      method: "GET",
      headers: { Range: "bytes=0-63", "User-Agent": UA3, Accept: "*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(4e3)
    });
    if (res.status !== 200 && res.status !== 206) return false;
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    try {
      await res.body?.cancel();
    } catch {
    }
    if (ct.includes("text/html") || ct.includes("application/json")) return false;
    return ct.startsWith("audio/") || ct.startsWith("video/") || ct === "application/octet-stream" || ct === "";
  } catch {
    return false;
  }
}
function buildCobaltAuthHeader(rawKey) {
  const key = (rawKey || "").trim();
  if (!key) return void 0;
  if (/^(?:Api-Key|Bearer)\s+/i.test(key)) return key;
  return `Api-Key ${key}`;
}
function extractCobaltStreamUrl(data) {
  if (!data || typeof data !== "object") return null;
  if (data.status === "error") return null;
  if (data.status === "local-processing") {
    const tunnelList = Array.isArray(data.tunnel) ? data.tunnel : [];
    const usable = (data.type === "audio" || data.type === "proxy" || data.type === "remux" || tunnelList.length === 1) && typeof tunnelList[0] === "string" && /^https?:\/\//i.test(tunnelList[0]) ? tunnelList[0] : null;
    if (!usable) return null;
    const mime = typeof data?.output?.type === "string" && data.output.type ? data.output.type : void 0;
    return { url: usable, contentType: mime };
  }
  const streamUrl = data?.url || data?.picker?.[0]?.url;
  if (streamUrl && typeof streamUrl === "string" && /^https?:\/\//i.test(streamUrl)) {
    return { url: streamUrl };
  }
  return null;
}
async function requestPrivateCobalt(_targetUrl, v10Bodies, legacyBody, defaultContentType, env2) {
  const instances = getPrivateCobaltInstances(env2);
  if (instances.length === 0) return null;
  const authHeader = buildCobaltAuthHeader(
    env2?.COBALT_API_KEY || (typeof process !== "undefined" ? process.env?.COBALT_API_KEY : void 0)
  );
  const tryInstance = /* @__PURE__ */ __name(async (base) => {
    const cleanBase = base.replace(/\/+$/, "");
    const headers = {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": UA3,
      ...authHeader ? { Authorization: authHeader } : {}
    };
    const attempts = [
      ...v10Bodies.map((body) => [`${cleanBase}/`, body]),
      [`${cleanBase}/api/json`, legacyBody]
    ];
    for (const [endpoint, body] of attempts) {
      try {
        const resp = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(5e3)
        });
        const data = await resp.json().catch(() => null);
        if (resp.status === 401 || resp.status === 403) {
          break;
        }
        const errCode = String(data?.error?.code || "");
        if (errCode.includes("turnstile") || errCode.includes("youtube.login") || errCode.includes("auth")) {
          break;
        }
        if (!resp.ok || data?.status === "error") continue;
        const extracted = extractCobaltStreamUrl(data);
        if (extracted?.url) {
          const isTunnel = data?.status === "tunnel" || data?.status === "local-processing" || isCobaltTunnelUrl(extracted.url);
          if (!isTunnel) {
            const playable = await verifyCobaltMediaUrl(extracted.url);
            if (!playable) continue;
          }
          return {
            url: extracted.url,
            contentType: extracted.contentType || defaultContentType,
            filename: typeof data?.filename === "string" ? data.filename : void 0
          };
        }
      } catch {
      }
    }
    throw new Error("Private Cobalt extraction failed");
  }, "tryInstance");
  try {
    return await Promise.any(instances.map(tryInstance));
  } catch {
    return null;
  }
}
async function resolveCobaltAudio(videoIdOrUrl, env2) {
  const targetUrl = videoIdOrUrl.startsWith("http") ? videoIdOrUrl : `https://www.youtube.com/watch?v=${videoIdOrUrl}`;
  const res = await requestPrivateCobalt(
    targetUrl,
    [
      { url: targetUrl, downloadMode: "audio", audioFormat: "mp3", audioBitrate: "320", alwaysProxy: true },
      { url: targetUrl, downloadMode: "audio", audioFormat: "best", alwaysProxy: true },
      { url: targetUrl, downloadMode: "audio", audioFormat: "mp3", audioBitrate: "128" }
    ],
    { url: targetUrl, isAudioOnly: true, audioFormat: "mp3", downloadMode: "auto", alwaysProxy: true },
    "audio/mpeg",
    env2
  );
  return res ? { url: res.url, contentType: res.contentType } : null;
}
var UA3, cachedScClientId;
var init_musicFallbackResolver = __esm({
  "src/server/musicFallbackResolver.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    UA3 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    __name(isBogusArtistName, "isBogusArtistName");
    __name(normText, "normText");
    __name(scoreAudioCandidate, "scoreAudioCandidate");
    __name(verifyAudioStreamUrl, "verifyAudioStreamUrl");
    cachedScClientId = null;
    __name(getSoundCloudClientId, "getSoundCloudClientId");
    __name(resolveTranscodings, "resolveTranscodings");
    __name(searchSoundCloudTracks, "searchSoundCloudTracks");
    __name(resolveSoundCloudTrackById, "resolveSoundCloudTrackById");
    __name(cleanQueryTitle, "cleanQueryTitle");
    __name(searchSaavnTracks, "searchSaavnTracks");
    __name(searchItunesTracks, "searchItunesTracks");
    __name(resolvePipedAudioStream, "resolvePipedAudioStream");
    __name(resolveSaavnAudio, "resolveSaavnAudio");
    __name(resolveSoundCloudAudio, "resolveSoundCloudAudio");
    __name(resolveDirectAudioCandidates, "resolveDirectAudioCandidates");
    __name(resolveNonYoutubeFallbackAudio, "resolveNonYoutubeFallbackAudio");
    __name(rewriteAudioHlsPlaylist, "rewriteAudioHlsPlaylist");
    __name(isCobaltTunnelUrl, "isCobaltTunnelUrl");
    __name(getPrivateCobaltInstances, "getPrivateCobaltInstances");
    __name(hasPrivateCobaltConfigured, "hasPrivateCobaltConfigured");
    __name(verifyCobaltMediaUrl, "verifyCobaltMediaUrl");
    __name(buildCobaltAuthHeader, "buildCobaltAuthHeader");
    __name(extractCobaltStreamUrl, "extractCobaltStreamUrl");
    __name(requestPrivateCobalt, "requestPrivateCobalt");
    __name(resolveCobaltAudio, "resolveCobaltAudio");
  }
});

// src/server/lyricsEngine.ts
function decodeXmlEntities(str) {
  return String(str || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}
function cleanTrackTitleForLyrics(title2, artist) {
  let clean = decodeXmlEntities(title2).replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, "").replace(/\s*\[(feat\.?|ft\.?|with)\s+[^\]]+\]/gi, "").replace(
    /\s*\((?:official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|clean(?:\s*version)?|explicit(?:\s*version)?|remaster(?:ed)?[^)]*|deluxe[^)]*|bonus\s*track|hq|hd|4k|1080p)\)/gi,
    ""
  ).replace(
    /\s*\[(?:official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|clean(?:\s*version)?|explicit(?:\s*version)?|remaster(?:ed)?[^\]]*|deluxe[^\]]*|bonus\s*track|free\s*dl|hq|hd|4k|1080p)\]/gi,
    ""
  ).replace(/\s*\((?:feat\.?|ft\.?|featuring|with)\s+[^)]+\)/gi, "").replace(/\s*\[(?:feat\.?|ft\.?|featuring|with)\s+[^\]]+\]/gi, "").replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, "").replace(/\s*\(prod\.?\s+by\s+[^)]+\)/gi, "").replace(/\s*\([^)]*\b(?:edit|remix|flip|version|demo|mix|instrumental|sped|slowed|reverb|mashup|bootleg)\b[^)]*\)/gi, "").replace(/\s*\[[^\]]*\b(?:edit|remix|flip|version|demo|mix|instrumental|sped|slowed|reverb|mashup|bootleg)\b[^\]]*\]/gi, "").replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit|clean|official\s*audio|audio|lyrics?|lyric video)$/gi, "").replace(/\s*\|\s*official.*$/gi, "").replace(/\s+/g, " ").trim();
  if (artist) {
    const firstArtist = artist.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].replace(/\s*-\s*topic$/i, "").trim();
    if (firstArtist && clean.toLowerCase().startsWith(`${firstArtist.toLowerCase()} - `)) {
      clean = clean.slice(firstArtist.length + 3).trim();
    }
  }
  return clean;
}
function stripVariantSuffixForBaseLyrics(title2) {
  return String(title2 || "").replace(
    /\s*\((?:[^)]*\b(?:extended|long\s+version|full\s+version|full\s+length|album\s+version|club\s+mix|club\s+edit|radio\s+edit|single\s+edit|single\s+version|slowed(?:\s*(?:\+|&|and)\s*reverb)?|reverb|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|chopped(?:\s*(?:\+|&|and)\s*screwed)?|8d|bass\s*boosted|acoustic(?:\s+version)?|live(?:\s+at[^)]*)?|unplugged|demo|vip|edit|version)\b[^)]*)\)/gi,
    ""
  ).replace(
    /\s*\[(?:[^\]]*\b(?:extended|long\s+version|full\s+version|full\s+length|album\s+version|club\s+mix|club\s+edit|radio\s+edit|single\s+edit|slowed(?:\s*(?:\+|&|and)\s*reverb)?|reverb|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|chopped|8d|live|version)\b[^\]]*)\]/gi,
    ""
  ).replace(
    /\s*[-–—]\s*(?:extended(?:\s+(?:mix|version|cut|edit))?|long\s+version|full\s+version|club\s+mix|slowed(?:\s*(?:\+|&|and)?\s*reverb)?|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|live(?:\s+at.*)?|single\s+edit|album\s+version).*$/i,
    ""
  ).replace(/\s+/g, " ").trim();
}
function isTempoScaledTitle(rawTitle) {
  return /\b(?:slowed|reverb|sped[\s-]+up|speed[\s-]+up|nightcore|chopped|screwed|pitched)\b/i.test(rawTitle);
}
function normLyricMatchText(str) {
  return decodeXmlEntities(str).toLowerCase().replace(/!/g, "i").replace(/\$/g, "s").replace(/@/g, "a").replace(/[\x27\u2019`*.]/g, "").replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric|extended|slowed|reverb|sped|nightcore|mix)[^)]*\)/gi, " ").replace(/\[[^\]]*\]/g, " ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function getLyricsSearchCandidates(rawTitle, rawArtist) {
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  const add = /* @__PURE__ */ __name((title2, artist, priority = 50) => {
    const t = cleanTrackTitleForLyrics(title2);
    let a = (artist || "").replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, "").replace(/\s*official$/i, "").replace(/\s*music$/i, "").trim();
    if (!t) return;
    if (isBogusArtistName(a)) a = "";
    const key = `${t.toLowerCase()}:::${a.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push({ title: t, artist: a, priority });
    }
    const lowA = a.toLowerCase();
    const aliases = ARTIST_ALIASES[lowA];
    if (aliases) {
      for (const al of aliases) {
        const alKey = `${t.toLowerCase()}:::${al}`;
        if (!seen.has(alKey)) {
          seen.add(alKey);
          candidates.push({ title: t, artist: al, priority: priority - 4 });
        }
      }
    }
  }, "add");
  const cleanT = cleanTrackTitleForLyrics(rawTitle);
  const cleanA = (rawArtist || "").replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, "").trim();
  const artistIsBogus = isBogusArtistName(cleanA);
  const dashMatch = rawTitle.match(/^([^-–—|:]{2,55})\s*[-–—|:]\s*(.+)$/);
  let titleHasArtist = false;
  if (dashMatch) {
    const p1 = cleanTrackTitleForLyrics(dashMatch[1].trim());
    let p2 = cleanTrackTitleForLyrics(dashMatch[2].trim());
    p2 = p2.replace(/\s+x\s+.*$/i, "").trim();
    const lowP1 = p1.toLowerCase();
    const lowP2 = p2.toLowerCase();
    const lowA = cleanA.toLowerCase();
    const artistMatchesP1 = lowA && (lowP1 === lowA || lowP1.includes(lowA) || lowA.includes(lowP1));
    const artistMatchesP2 = lowA && (lowP2 === lowA || lowP2.includes(lowA) || lowA.includes(lowP2));
    if (artistMatchesP1) {
      add(p2, p1, 100);
      titleHasArtist = true;
    } else if (artistMatchesP2) {
      add(p1, p2, 100);
      titleHasArtist = true;
    } else {
      add(p2, p1, 95);
      add(p1, p2, 90);
      titleHasArtist = true;
    }
  }
  const byMatch = rawTitle.match(/^(.+?)\s+(?:by|prod\.?\s+by)\s+([^-–—(]+)/i);
  if (byMatch) {
    add(cleanTrackTitleForLyrics(byMatch[1]), byMatch[2].trim(), 85);
  }
  if (!artistIsBogus && cleanA) {
    add(cleanT, cleanA, titleHasArtist ? 80 : 100);
    const firstA = cleanA.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].trim();
    if (firstA && firstA.toLowerCase() !== cleanA.toLowerCase()) {
      add(cleanT, firstA, titleHasArtist ? 78 : 95);
    }
  } else {
    add(cleanT, "", 30);
  }
  return candidates.sort((a, b) => b.priority - a.priority);
}
function scoreLyricTitleAndArtistMatch(candTitle, candArtist, wantTitle, wantArtist) {
  const wt = normLyricMatchText(wantTitle);
  const wa = normLyricMatchText(wantArtist);
  const ct = candTitle ? normLyricMatchText(candTitle) : "";
  const ca = candArtist ? normLyricMatchText(candArtist) : "";
  let score = 0;
  if (ct && wt) {
    if (ct === wt) score += 160;
    else if (ct.includes(wt) || wt.includes(ct)) score += 100;
    else {
      const wWords = wt.split(" ").filter((w) => w.length > 1);
      const hits = wWords.filter((w) => ct.includes(w)).length;
      const ratio = wWords.length > 0 ? hits / wWords.length : 0;
      if (ratio < 0.45) return -700;
      score += Math.round(ratio * 80);
    }
  }
  if (ca && wa) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) score += 120;
    else {
      const aWords = wa.split(" ").filter((w) => w.length > 1);
      const hits = aWords.filter((w) => ca.includes(w) || ct && ct.includes(w)).length;
      if (aWords.length > 0 && hits > 0) {
        score += Math.round(hits / aWords.length * 80);
      } else if (ct.includes(wa) || wt.includes(ca)) {
        score += 40;
      } else if (isBogusArtistName(wantArtist)) {
        score -= 20;
      } else {
        score -= 320;
      }
    }
  } else if (!wa && ct && wt) {
    score += 40;
  }
  const cLow = `${candTitle || ""} ${candArtist || ""}`.toLowerCase();
  const wLow = `${wantTitle} ${wantArtist}`.toLowerCase();
  for (const tag of DERIVATIVE_LYRIC_TAGS) {
    if (cLow.includes(tag) && !wLow.includes(tag)) {
      score -= 360;
    }
  }
  return score;
}
function parseClockDurationSec(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  const s = String(raw || "").trim();
  if (!s) return void 0;
  if (/^\d+(?:\.\d+)?s?$/i.test(s)) {
    const val = parseFloat(s);
    return Number.isFinite(val) && val > 0 ? val : void 0;
  }
  const parts = s.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return void 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return void 0;
}
function parseTtmlTimestampMs(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  if (s.endsWith("ms")) return Math.round(parseFloat(s) || 0);
  if (s.endsWith("s")) return Math.round((parseFloat(s) || 0) * 1e3);
  if (!s.includes(":")) return Math.round((parseFloat(s) || 0) * 1e3);
  const parts = s.split(":");
  if (parts.length === 2) {
    return Math.round((Number(parts[0]) * 60 + Number(parts[1])) * 1e3);
  }
  if (parts.length === 3) {
    return Math.round((Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2])) * 1e3);
  }
  return 0;
}
function splitWordIntoSyllables(word) {
  if (Array.isArray(word.syllables) && word.syllables.length > 0) {
    return word.syllables;
  }
  const clean = word.text;
  if (!clean) return [];
  const startMs = word.startMs;
  const endMs = Math.max(startMs + 50, word.endMs);
  let chunks = [];
  if (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(clean)) {
    chunks = Array.from(clean);
  } else {
    const latinMatches = clean.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+(?:[^aeiouyAEIOUY](?![aeiouyAEIOUY]))*|[^aeiouyAEIOUY]+/g);
    chunks = latinMatches && latinMatches.length > 0 ? latinMatches : [clean];
  }
  if (chunks.length <= 1) {
    return [{ text: clean, startMs, endMs }];
  }
  const totalWeight = chunks.reduce((acc, c) => acc + Math.max(1, c.length), 0);
  const span = Math.max(60, endMs - startMs);
  let cursor = startMs;
  return chunks.map((chunk, idx) => {
    const share = Math.max(1, chunk.length) / totalWeight * span;
    const sStart = Math.round(cursor);
    const sEnd = idx === chunks.length - 1 ? endMs : Math.round(cursor + share);
    cursor += share;
    return {
      text: chunk,
      startMs: sStart,
      endMs: Math.max(sStart + 25, sEnd)
    };
  });
}
function attachSyllablesToLines(lines) {
  return lines.map((line) => ({
    ...line,
    words: line.words.map((w) => ({
      ...w,
      syllables: splitWordIntoSyllables(w)
    }))
  }));
}
function synthesizeWordsForLine(text, startMs, endMs) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  const totalSpan = Math.max(400, endMs - startMs);
  const totalChars = parts.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = startMs;
  return parts.map((word, idx) => {
    const share = Math.max(1, word.length) / totalChars * totalSpan;
    const wStart = Math.round(cursor);
    const wEnd = idx === parts.length - 1 ? Math.max(wStart + 80, endMs) : Math.round(cursor + share);
    cursor += share;
    const lw = { text: word, startMs: wStart, endMs: wEnd, spaceAfter: idx < parts.length - 1 };
    lw.syllables = splitWordIntoSyllables(lw);
    return lw;
  });
}
function groupSyllablesIntoWords(rawSyllables) {
  const words = [];
  let buf = [];
  const flushBuf = /* @__PURE__ */ __name((spaceAfter) => {
    if (buf.length === 0) return;
    const wordText = buf.map((b) => b.text).join("").trim();
    if (wordText) {
      words.push({
        text: wordText,
        startMs: buf[0].startMs,
        endMs: Math.max(buf[0].startMs + 40, buf[buf.length - 1].endMs),
        spaceAfter,
        syllables: buf.map((b) => ({
          text: b.text.trim(),
          romanized: b.romanized,
          startMs: b.startMs,
          endMs: Math.max(b.startMs + 25, b.endMs)
        })).filter((s) => s.text.length > 0)
      });
    }
    buf = [];
  }, "flushBuf");
  for (const s of rawSyllables) {
    if (!s.text) continue;
    const hasLeadingSpace = /^\s/.test(s.text);
    const hasTrailingSpace = /\s$/.test(s.text);
    if (hasLeadingSpace && buf.length > 0) flushBuf(true);
    const trimmed = s.text.trim();
    if (trimmed) {
      buf.push({ ...s, text: trimmed });
    }
    if (hasTrailingSpace) flushBuf(true);
  }
  flushBuf(false);
  if (words.length > 0) {
    words[words.length - 1].spaceAfter = false;
  }
  return words;
}
async function fetchFromLyricsPlus(params) {
  const qs = new URLSearchParams({
    title: params.title,
    artist: params.artist,
    source: params.sourceList || "apple,lyricsplus,musixmatch,spotify"
  });
  if (params.album) qs.set("album", params.album);
  if (params.duration && params.duration > 0) qs.set("duration", String(Math.round(params.duration)));
  for (const base of LYRICSPLUS_BASES) {
    try {
      const resp = await fetch(`${base}/v2/lyrics/get?${qs}`, {
        headers: { "User-Agent": UA4, Accept: "application/json" },
        signal: AbortSignal.timeout(4500)
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (!data || !Array.isArray(data.lyrics) || data.lyrics.length === 0) continue;
      const rawType = String(data.type || "").toLowerCase();
      const lines = [];
      let hasSyllableTiming = false;
      let hasRomanization = false;
      let hasTranslation = false;
      for (let i = 0; i < data.lyrics.length; i++) {
        const item = data.lyrics[i];
        const text = String(item?.text || "").trim();
        if (!text) continue;
        const startMs = Math.max(0, Math.round(Number(item.time ?? 0)));
        const nextItem = data.lyrics[i + 1];
        const nextStart = nextItem ? Math.round(Number(nextItem.time ?? startMs + 3e3)) : startMs + 3500;
        const itemDur = Number(item.duration ?? 0);
        const endMs = Math.max(startMs + 200, itemDur > 0 ? startMs + Math.round(itemDur) : nextStart);
        let words = [];
        if (Array.isArray(item.syllabus) && item.syllabus.length > 0) {
          hasSyllableTiming = true;
          const rawSyls = item.syllabus.map((s, sIdx) => {
            const sStart = Math.max(startMs, Math.round(Number(s?.time ?? startMs + sIdx * 100)));
            const sDur = Number(s?.duration ?? 0);
            const sEnd = Math.max(sStart + 25, sDur > 0 ? sStart + Math.round(sDur) : sStart + 180);
            return {
              text: String(s?.text || ""),
              startMs: sStart,
              endMs: sEnd,
              romanized: s?.transliteration ? String(s.transliteration) : void 0
            };
          });
          words = groupSyllablesIntoWords(rawSyls);
        }
        if (words.length === 0) {
          words = synthesizeWordsForLine(text, startMs, endMs);
        }
        const romanization = item?.transliteration ? String(item.transliteration).trim() : void 0;
        const translation = item?.translation ? String(item.translation).trim() : void 0;
        if (romanization) hasRomanization = true;
        if (translation) hasTranslation = true;
        lines.push({
          text,
          startMs,
          endMs,
          words,
          romanization,
          translation
        });
      }
      if (lines.length === 0) continue;
      lines.sort((a, b) => a.startMs - b.startMs);
      const syncType = hasSyllableTiming || rawType === "word" ? "syllable" : rawType === "line" ? "line" : "line";
      const upstreamSrc = data?.metadata?.source ? String(data.metadata.source) : "LyricsPlus";
      const matchedDuration = parseClockDurationSec(data?.metadata?.totalDuration);
      return {
        ok: true,
        found: true,
        syncType,
        trackName: data?.metadata?.title || params.title,
        artistName: data?.metadata?.artist || params.artist,
        albumName: data?.metadata?.album || params.album,
        source: `${upstreamSrc} via LyricsPlus`,
        language: data?.metadata?.language ? String(data.metadata.language) : void 0,
        hasRomanization,
        hasTranslation,
        matchedDuration,
        lines,
        plainLyrics: lines.map((l) => l.text).join("\n")
      };
    } catch {
    }
  }
  return null;
}
function stripTtmlBackgroundSpans(inner) {
  let out = "";
  let i = 0;
  while (i < inner.length) {
    const startIdx = inner.indexOf("<span", i);
    if (startIdx === -1) {
      out += inner.slice(i);
      break;
    }
    const openEnd = inner.indexOf(">", startIdx);
    if (openEnd === -1) {
      out += inner.slice(i);
      break;
    }
    const tagHeader = inner.slice(startIdx, openEnd + 1);
    if (!/ttm:role\s*=\s*["']x-bg["']|itunes:role\s*=\s*["']x-bg["']/i.test(tagHeader)) {
      out += inner.slice(i, openEnd + 1);
      i = openEnd + 1;
      continue;
    }
    out += inner.slice(i, startIdx);
    let depth = 1;
    let cursor = openEnd + 1;
    while (cursor < inner.length && depth > 0) {
      const nextOpen = inner.indexOf("<span", cursor);
      const nextClose = inner.indexOf("</span>", cursor);
      if (nextClose === -1) {
        cursor = inner.length;
        break;
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        cursor = nextOpen + 5;
      } else {
        depth--;
        cursor = nextClose + 7;
      }
    }
    i = cursor;
  }
  return out;
}
function parseAppleTtml(ttml, meta) {
  if (!ttml || !ttml.includes("<p")) return null;
  const timingAttr = ttml.match(/itunes:timing="([^"]+)"/i)?.[1]?.toLowerCase() || "";
  const bodyDurStr = ttml.match(/<body[^>]*\bdur="([^"]+)"/i)?.[1];
  const matchedDuration = parseClockDurationSec(bodyDurStr);
  const lang = ttml.match(/\bxml:lang="([^"]+)"/i)?.[1];
  const lines = [];
  let hasWordSpans = false;
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = pRegex.exec(ttml)) !== null) {
    const attrs = pm[1] || "";
    const cleanInner = stripTtmlBackgroundSpans(pm[2] || "");
    const beginStr = attrs.match(/\bbegin="([^"]+)"/i)?.[1];
    const endStr = attrs.match(/\bend="([^"]+)"/i)?.[1];
    if (!beginStr) continue;
    const startMs = parseTtmlTimestampMs(beginStr);
    const parsedEnd = endStr ? parseTtmlTimestampMs(endStr) : startMs + 3e3;
    const endMs = Math.max(startMs + 200, parsedEnd);
    const spanMatches = [...cleanInner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi)];
    const timedSpans = spanMatches.map((sm) => {
      const sAttrs = sm[1] || "";
      const sBegin = sAttrs.match(/\bbegin="([^"]+)"/i)?.[1];
      const sEnd = sAttrs.match(/\bend="([^"]+)"/i)?.[1];
      if (!sBegin) return null;
      const rawTxt = decodeXmlEntities(sm[2].replace(/<[^>]+>/g, ""));
      const trailing = sm[3] || "";
      const sStartMs = parseTtmlTimestampMs(sBegin);
      const sEndMs = Math.max(sStartMs + 25, sEnd ? parseTtmlTimestampMs(sEnd) : sStartMs + 200);
      return {
        text: rawTxt + trailing,
        startMs: sStartMs,
        endMs: sEndMs
      };
    }).filter((x) => Boolean(x && x.text.trim()));
    const fullText = decodeXmlEntities(cleanInner.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (!fullText) continue;
    let words;
    if (timedSpans.length > 0) {
      hasWordSpans = true;
      words = groupSyllablesIntoWords(timedSpans);
      if (words.length === 0) words = synthesizeWordsForLine(fullText, startMs, endMs);
    } else {
      words = synthesizeWordsForLine(fullText, startMs, endMs);
    }
    lines.push({
      text: fullText,
      startMs,
      endMs,
      words
    });
  }
  if (lines.length === 0) return null;
  lines.sort((a, b) => a.startMs - b.startMs);
  const syncType = hasWordSpans || timingAttr === "word" ? "syllable" : "line";
  return {
    ok: true,
    found: true,
    syncType,
    trackName: meta.title,
    artistName: meta.artist,
    albumName: meta.album,
    source: "Apple Music via BetterLyrics",
    language: lang,
    matchedDuration,
    lines,
    plainLyrics: lines.map((l) => l.text).join("\n")
  };
}
async function fetchFromBetterLyrics(params) {
  if (!params.duration || params.duration <= 0) return null;
  try {
    const qs = new URLSearchParams({
      s: params.title,
      a: params.artist,
      d: String(Math.round(params.duration))
    });
    if (params.album) qs.set("al", params.album);
    const resp = await fetch(`https://lyrics-api.boidu.dev/getLyrics?${qs}`, {
      headers: { "User-Agent": UA4, Accept: "application/json" },
      signal: AbortSignal.timeout(4200)
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (typeof data?.ttml !== "string" || !data.ttml) return null;
    return parseAppleTtml(data.ttml, params);
  } catch {
    return null;
  }
}
function unquoteYamlString(raw) {
  const s = raw.trim();
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return s;
}
function parseLrcLibWordYaml(yaml) {
  const lines = [];
  const rawLines = yaml.split(/\r?\n/);
  let currentLine = null;
  let currentWord = null;
  let inLines = false;
  let inWords = false;
  const flushWord = /* @__PURE__ */ __name(() => {
    if (currentLine && currentWord && typeof currentWord.text === "string") {
      const rawText = currentWord.text;
      const text = rawText.trim();
      if (text) {
        currentLine.words.push({
          text,
          startMs: currentWord.startMs ?? currentLine.startMs,
          endMs: currentWord.endMs ?? -1,
          spaceAfter: /\s$/.test(rawText)
        });
      }
    }
    currentWord = null;
  }, "flushWord");
  const flushLine = /* @__PURE__ */ __name(() => {
    flushWord();
    if (currentLine && currentLine.text.trim()) {
      currentLine.text = currentLine.text.trim();
      if (currentLine.words.length === 0) {
        currentLine.words = synthesizeWordsForLine(currentLine.text, currentLine.startMs, currentLine.endMs);
      } else {
        const lineEnd = currentLine.endMs > currentLine.startMs ? currentLine.endMs : (currentLine.words[currentLine.words.length - 1]?.startMs || currentLine.startMs) + 800;
        currentLine.endMs = lineEnd;
        for (let i = 0; i < currentLine.words.length; i++) {
          const w = currentLine.words[i];
          const next = currentLine.words[i + 1];
          const maxAllowedEnd = next && next.startMs > w.startMs ? next.startMs : lineEnd;
          if (w.endMs <= w.startMs) {
            w.endMs = Math.max(w.startMs + 60, maxAllowedEnd);
          } else if (next && w.endMs > next.startMs && next.startMs > w.startMs) {
            w.endMs = next.startMs;
          }
          if (i === currentLine.words.length - 1) {
            w.spaceAfter = false;
          }
          w.syllables = splitWordIntoSyllables(w);
        }
      }
      lines.push(currentLine);
    }
    currentLine = null;
    inWords = false;
  }, "flushLine");
  for (const line of rawLines) {
    if (!inLines) {
      if (line.trim() === "lines:") inLines = true;
      continue;
    }
    if (/^- text:\s*(.*)$/.test(line)) {
      flushLine();
      const match = line.match(/^- text:\s*(.*)$/);
      currentLine = {
        text: unquoteYamlString(match?.[1] || ""),
        startMs: 0,
        endMs: 0,
        words: []
      };
      inWords = false;
      continue;
    }
    if (!currentLine) continue;
    if (!inWords) {
      const sm = line.match(/^\s{2}start_ms:\s*(\d+)/);
      if (sm) {
        currentLine.startMs = Number(sm[1]);
        continue;
      }
      const em = line.match(/^\s{2}end_ms:\s*(\d+)/);
      if (em) {
        currentLine.endMs = Number(em[1]);
        continue;
      }
      if (/^\s{2}words:\s*$/.test(line)) {
        inWords = true;
        continue;
      }
    } else {
      const wm = line.match(/^\s{2}- text:\s*(.*)$/);
      if (wm) {
        flushWord();
        currentWord = { text: unquoteYamlString(wm[1]) };
        continue;
      }
      if (currentWord) {
        const wsm = line.match(/^\s{4}start_ms:\s*(\d+)/);
        if (wsm) {
          currentWord.startMs = Number(wsm[1]);
          continue;
        }
        const wem = line.match(/^\s{4}end_ms:\s*(\d+)/);
        if (wem) {
          currentWord.endMs = Number(wem[1]);
          continue;
        }
      }
    }
  }
  flushLine();
  lines.sort((a, b) => a.startMs - b.startMs);
  return lines;
}
function parseTimestampMs(mins, secs, frac) {
  const m = Number(mins);
  const s = Number(secs);
  const f = frac || "0";
  const ms = f.length === 3 ? Number(f) : f.length === 2 ? Number(f) * 10 : Number(f) * 100;
  return m * 6e4 + s * 1e3 + ms;
}
function parseEnhancedWords(rawBody, lineStartMs, lineEndMs) {
  const tokenRegex = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>([^<]*)/g;
  const matches = [...rawBody.matchAll(tokenRegex)];
  if (matches.length === 0) return null;
  const rawWords = [];
  for (const m of matches) {
    const startMs = parseTimestampMs(m[1], m[2], m[3]);
    const text = (m[4] || "").trim();
    if (!text) continue;
    rawWords.push({
      text,
      startMs,
      spaceAfter: /\s$/.test(m[4] || "") || true
    });
  }
  if (rawWords.length === 0) return null;
  const effLineEnd = Math.max(lineEndMs, (rawWords[rawWords.length - 1]?.startMs || lineStartMs) + 400);
  return rawWords.map((w, idx) => {
    const next = rawWords[idx + 1];
    const endMs = next ? Math.max(w.startMs + 50, next.startMs) : effLineEnd;
    const lw = {
      text: w.text,
      startMs: w.startMs,
      endMs,
      spaceAfter: idx < rawWords.length - 1 ? w.spaceAfter : false
    };
    lw.syllables = splitWordIntoSyllables(lw);
    return lw;
  });
}
function parseStandardLrc(lrc, durationSec) {
  const entries = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const tags = [...rawLine.matchAll(/\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (tags.length === 0) continue;
    const rawBody = rawLine.replace(/\[[^\]]+\]/g, "").trim();
    const text = rawBody.replace(/<\d{1,3}:\d{2}(?:\.\d{1,3})?>/g, "").trim();
    if (!text) continue;
    for (const tag of tags) {
      entries.push({ startMs: parseTimestampMs(tag[1], tag[2], tag[3]), rawBody, text });
    }
  }
  entries.sort((a, b) => a.startMs - b.startMs);
  let hasEnhancedWords = false;
  const fallbackEndMs = durationSec && durationSec > 0 ? durationSec * 1e3 : (entries[entries.length - 1]?.startMs || 0) + 5e3;
  const lines = entries.map((entry, idx) => {
    const nextStart = entries[idx + 1]?.startMs;
    const endMs = nextStart ? Math.max(entry.startMs + 350, nextStart - 60) : Math.max(entry.startMs + 2500, fallbackEndMs);
    const enhanced = parseEnhancedWords(entry.rawBody, entry.startMs, endMs);
    if (enhanced && enhanced.length > 0) hasEnhancedWords = true;
    return {
      text: entry.text,
      startMs: entry.startMs,
      endMs,
      words: enhanced && enhanced.length > 0 ? enhanced : synthesizeWordsForLine(entry.text, entry.startMs, endMs)
    };
  });
  return { lines, hasEnhancedWords };
}
function hasLrcTimestampTags(raw) {
  return typeof raw === "string" && /\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/.test(raw);
}
function mapLrcRecordToResponse(record, source, fallbackDuration) {
  if (!record) return null;
  const matchedDuration = Number(record.duration || fallbackDuration || 0) || void 0;
  if (record.instrumental) {
    return {
      ok: true,
      found: true,
      syncType: "plain",
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      instrumental: true,
      matchedDuration,
      lines: [],
      plainLyrics: "Instrumental track"
    };
  }
  if (record.hasWordSync && typeof record.lyricsfile === "string" && record.lyricsfile.includes("words:")) {
    const lines = attachSyllablesToLines(parseLrcLibWordYaml(record.lyricsfile));
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: "word",
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (Word Sync)`,
        matchedDuration,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join("\n")
      };
    }
  }
  if (hasLrcTimestampTags(record.syncedLyrics)) {
    const { lines, hasEnhancedWords } = parseStandardLrc(record.syncedLyrics, record.duration || fallbackDuration);
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: hasEnhancedWords ? "word" : "line",
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (${hasEnhancedWords ? "Enhanced Word Sync" : "Line Sync"})`,
        matchedDuration,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join("\n")
      };
    }
  }
  if (typeof record.plainLyrics === "string" && record.plainLyrics.trim()) {
    return {
      ok: true,
      found: true,
      syncType: "plain",
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      matchedDuration,
      lines: [],
      plainLyrics: record.plainLyrics
    };
  }
  return null;
}
async function fetchFromLrcLib(params) {
  const tryGet = /* @__PURE__ */ __name(async (artistName, trackName, dur) => {
    const qs = new URLSearchParams({ artist_name: artistName, track_name: trackName });
    if (params.album) qs.set("album_name", params.album);
    if (dur && dur > 0) qs.set("duration", String(Math.round(dur)));
    const resp = await fetch(`https://lrclib.net/api/get?${qs}`, {
      headers: { "User-Agent": UA4 },
      signal: AbortSignal.timeout(4500)
    });
    if (!resp.ok) return null;
    return await resp.json();
  }, "tryGet");
  const targetDur = params.audioDuration || params.catalogDuration;
  let rec = await tryGet(params.rawArtist || params.firstArtist, params.rawTitle || params.cleanTitle, targetDur).catch(() => null);
  if ((!rec || !hasLrcTimestampTags(rec.syncedLyrics) && !rec.hasWordSync) && (params.cleanTitle !== params.rawTitle || params.firstArtist !== params.rawArtist)) {
    const cleanRec = await tryGet(params.firstArtist, params.cleanTitle, targetDur).catch(() => null);
    if (cleanRec && (hasLrcTimestampTags(cleanRec.syncedLyrics) || cleanRec.hasWordSync || !rec)) rec = cleanRec;
  }
  let mapped = mapLrcRecordToResponse(rec, "LRCLIB", targetDur);
  if (mapped && (mapped.syncType === "word" || mapped.syncType === "line")) {
    return mapped;
  }
  for (const searchUrl of [
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(params.cleanTitle)}&artist_name=${encodeURIComponent(params.firstArtist)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(`${params.cleanTitle} ${params.firstArtist}`.trim())}`
  ]) {
    try {
      const sr = await fetch(searchUrl, {
        headers: { "User-Agent": UA4 },
        signal: AbortSignal.timeout(4200)
      });
      if (!sr.ok) continue;
      const list = await sr.json();
      if (Array.isArray(list) && list.length > 0) {
        const sorted = [...list].map((r) => {
          const metaMatch = scoreLyricTitleAndArtistMatch(
            r.trackName,
            r.artistName,
            params.cleanTitle,
            params.firstArtist
          );
          const syncPts = r.hasWordSync && typeof r.lyricsfile === "string" ? 320 : hasLrcTimestampTags(r.syncedLyrics) ? 220 : r.plainLyrics ? 30 : 0;
          const durPenalty = targetDur && r.duration ? Math.abs(Number(r.duration) - targetDur) <= 3 ? -80 : Math.min(350, Math.abs(Number(r.duration) - targetDur) * 12) : 0;
          return { r, total: metaMatch + syncPts - durPenalty };
        }).filter((x) => x.total > -180).sort((a, b) => b.total - a.total);
        if (sorted.length > 0) {
          const best = mapLrcRecordToResponse(sorted[0].r, "LRCLIB", targetDur);
          if (best && (best.syncType === "word" || best.syncType === "line" || !mapped)) {
            mapped = best;
            if (best.syncType === "word" || best.syncType === "line") return best;
          }
        }
      }
    } catch {
    }
  }
  return mapped;
}
async function fetchFromNetEase(params) {
  try {
    const q = `${params.title} ${params.artist}`.trim();
    if (!q) return null;
    const sResp = await fetch(
      `https://music.163.com/api/search/get?s=${encodeURIComponent(q)}&type=1&limit=5`,
      {
        headers: { "User-Agent": UA4, Referer: "https://music.163.com/" },
        signal: AbortSignal.timeout(3500)
      }
    );
    if (!sResp.ok) return null;
    const sJson = await sResp.json();
    const songs = Array.isArray(sJson?.result?.songs) ? sJson.result.songs : [];
    const ranked = songs.map((song) => {
      const sArtist = Array.isArray(song?.artists) ? song.artists.map((a) => a?.name || "").join(", ") : "";
      const sDur = Number(song?.duration || 0) / 1e3;
      let score = scoreLyricTitleAndArtistMatch(song?.name, sArtist, params.title, params.artist);
      if (params.duration && params.duration > 15 && sDur > 15) {
        const diff = Math.abs(sDur - params.duration);
        if (diff > Math.max(15, params.duration * 0.24)) score -= 450;
        else if (diff <= 4) score += 80;
      }
      return { song, sArtist, sDur, score };
    }).filter((x) => x.score > -180 && x.song?.id).sort((a, b) => b.score - a.score);
    const pick = ranked[0];
    if (!pick) return null;
    const lResp = await fetch(
      `https://music.163.com/api/song/lyric?id=${pick.song.id}&lv=1&kv=1&tv=-1`,
      {
        headers: { "User-Agent": UA4, Referer: "https://music.163.com/" },
        signal: AbortSignal.timeout(3500)
      }
    );
    if (!lResp.ok) return null;
    const lJson = await lResp.json();
    const rawLrc = String(lJson?.lrc?.lyric || "");
    if (!hasLrcTimestampTags(rawLrc)) return null;
    const { lines, hasEnhancedWords } = parseStandardLrc(rawLrc, pick.sDur || params.duration);
    if (lines.length < 3) return null;
    return {
      ok: true,
      found: true,
      syncType: hasEnhancedWords ? "word" : "line",
      trackName: pick.song.name || params.title,
      artistName: pick.sArtist || params.artist,
      source: "NetEase Cloud Music",
      matchedDuration: pick.sDur > 0 ? Math.round(pick.sDur) : void 0,
      lines,
      plainLyrics: lines.map((l) => l.text).join("\n")
    };
  } catch {
    return null;
  }
}
async function lookupCanonicalTrackDuration(title2, artist) {
  try {
    const q = `${title2} ${artist}`.trim();
    if (!q) return void 0;
    const resp = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=4`,
      { signal: AbortSignal.timeout(2200) }
    );
    if (!resp.ok) return void 0;
    const json = await resp.json();
    const results = Array.isArray(json?.results) ? json.results : [];
    const best = results.map((r) => ({
      dur: Number(r?.trackTimeMillis || 0) / 1e3,
      sc: scoreLyricTitleAndArtistMatch(r?.trackName, r?.artistName, title2, artist)
    })).filter((x) => x.dur > 15 && x.sc > 0).sort((a, b) => b.sc - a.sc)[0];
    return best ? Math.round(best.dur) : void 0;
  } catch {
    return void 0;
  }
}
function buildAutoSyncedLinesFromPlain(plainText, durationSec) {
  const rawLines = plainText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0 && !/^\[(?:verse|chorus|bridge|intro|outro|pre-chorus|hook|refrain|instrumental).*\]$/i.test(l));
  if (rawLines.length === 0) return [];
  const totalMs = Math.max(4e4, Math.round((durationSec && durationSec > 20 ? durationSec : Math.max(90, rawLines.length * 3.8)) * 1e3));
  const introPadMs = Math.min(8e3, Math.round(totalMs * 0.055));
  const outroPadMs = Math.min(7e3, Math.round(totalMs * 0.045));
  const activeSpanMs = Math.max(15e3, totalMs - introPadMs - outroPadMs);
  const weights = rawLines.map((l) => Math.max(6, Math.min(90, l.replace(/\s+/g, "").length + 4)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = introPadMs;
  return rawLines.map((text, idx) => {
    const share = weights[idx] / totalWeight * activeSpanMs;
    const startMs = Math.round(cursor);
    const endMs = Math.max(startMs + 600, Math.round(cursor + share - 60));
    cursor += share;
    return {
      text,
      startMs,
      endMs,
      words: synthesizeWordsForLine(text, startMs, endMs)
    };
  });
}
async function enrichLyricsWithTranslationAndRomanization(resp, opts) {
  if (!resp.found || resp.instrumental) return resp;
  const sampleText = resp.lines.length > 0 ? resp.lines.slice(0, 10).map((l) => l.text).join("\n") : (resp.plainLyrics || "").split("\n").slice(0, 10).join("\n");
  const hasNonLatin = NON_LATIN_REGEX.test(sampleText);
  const needTranslation = opts.wantTranslation && !resp.hasTranslation;
  const needRomanization = (opts.wantRomanization || hasNonLatin) && !resp.hasRomanization && hasNonLatin;
  if (!needTranslation && !needRomanization) return resp;
  const translateLinesBatch = /* @__PURE__ */ __name(async (texts) => {
    const joined = texts.join("\n");
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm&q=${encodeURIComponent(joined)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!r.ok) return null;
    const json = await r.json();
    const segments = Array.isArray(json?.[0]) ? json[0] : [];
    const detectedLang = typeof json?.[2] === "string" ? json[2] : void 0;
    let fullTrans = "";
    let fullRom = "";
    for (const seg of segments) {
      if (typeof seg?.[0] === "string") fullTrans += seg[0];
      if (typeof seg?.[3] === "string") fullRom += (fullRom && !fullRom.endsWith("\n") && !seg[3].startsWith("\n") ? " " : "") + seg[3];
    }
    return {
      detectedLang,
      translations: fullTrans ? fullTrans.split("\n") : [],
      romanizations: fullRom ? fullRom.split("\n") : []
    };
  }, "translateLinesBatch");
  if (resp.lines.length > 0) {
    try {
      const batchSize = 28;
      let detectedLang = resp.language;
      const updatedLines = [...resp.lines];
      const tasks = [];
      for (let start = 0; start < updatedLines.length; start += batchSize) {
        const end = Math.min(updatedLines.length, start + batchSize);
        const slice = updatedLines.slice(start, end).map((l) => l.text.replace(/\n/g, " "));
        tasks.push(
          translateLinesBatch(slice).then((res) => {
            if (!res) return;
            if (res.detectedLang && !detectedLang) detectedLang = res.detectedLang;
            for (let offset = 0; offset < slice.length; offset++) {
              const targetIdx = start + offset;
              const tr = res.translations[offset]?.trim();
              const rm = res.romanizations[offset]?.trim();
              updatedLines[targetIdx] = {
                ...updatedLines[targetIdx],
                translation: opts.wantTranslation && tr && tr.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase() ? tr : updatedLines[targetIdx].translation,
                romanization: (opts.wantRomanization || hasNonLatin) && rm && rm.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase() ? rm : updatedLines[targetIdx].romanization
              };
            }
          }).catch(() => {
          })
        );
      }
      await Promise.all(tasks);
      const hasRom = updatedLines.some((l) => Boolean(l.romanization));
      const hasTr = updatedLines.some((l) => Boolean(l.translation));
      return {
        ...resp,
        language: detectedLang,
        hasRomanization: resp.hasRomanization || hasRom,
        hasTranslation: resp.hasTranslation || hasTr,
        lines: updatedLines
      };
    } catch {
      return resp;
    }
  }
  if (resp.plainLyrics) {
    try {
      const plainLines = resp.plainLyrics.split(/\r?\n/).slice(0, 60);
      const res = await translateLinesBatch(plainLines);
      if (res) {
        const mappedLines = plainLines.map((txt, idx) => ({
          text: txt,
          startMs: 0,
          endMs: 0,
          words: [],
          translation: opts.wantTranslation ? res.translations[idx]?.trim() : void 0,
          romanization: opts.wantRomanization || hasNonLatin ? res.romanizations[idx]?.trim() : void 0
        }));
        return {
          ...resp,
          language: res.detectedLang || resp.language,
          hasRomanization: mappedLines.some((l) => Boolean(l.romanization)),
          hasTranslation: mappedLines.some((l) => Boolean(l.translation)),
          lines: mappedLines
        };
      }
    } catch {
    }
  }
  return resp;
}
function adaptLyricsTimingToDuration(resp, rawTitle, targetDuration) {
  if (!resp.found || resp.instrumental || resp.estimatedSync || resp.lines.length === 0) {
    return resp;
  }
  if (!targetDuration || targetDuration <= 15) return resp;
  const lastLineEnd = resp.lines[resp.lines.length - 1]?.endMs || 0;
  const srcDurSec = resp.matchedDuration && resp.matchedDuration > 15 ? resp.matchedDuration : lastLineEnd > 15e3 ? lastLineEnd / 1e3 : targetDuration;
  const diffSec = targetDuration - srcDurSec;
  if (Math.abs(diffSec) <= 4) return resp;
  const ratio = targetDuration / srcDurSec;
  const scalePoint = /* @__PURE__ */ __name((ms, scale, shift = 0) => Math.max(0, Math.round(ms * scale + shift)), "scalePoint");
  if (isTempoScaledTitle(rawTitle) && ratio >= 0.55 && ratio <= 1.75) {
    const scaledLines = resp.lines.map((line) => ({
      ...line,
      startMs: scalePoint(line.startMs, ratio),
      endMs: Math.max(scalePoint(line.startMs, ratio) + 120, scalePoint(line.endMs, ratio)),
      words: line.words.map((w) => {
        const ws = scalePoint(w.startMs, ratio);
        const we = Math.max(ws + 40, scalePoint(w.endMs, ratio));
        return {
          ...w,
          startMs: ws,
          endMs: we,
          syllables: w.syllables?.map((s) => {
            const ss = scalePoint(s.startMs, ratio);
            const se = Math.max(ss + 25, scalePoint(s.endMs, ratio));
            return { ...s, startMs: ss, endMs: se };
          })
        };
      })
    }));
    return {
      ...resp,
      lines: scaledLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true
    };
  }
  if (diffSec > 4 && ratio <= 2.8) {
    const srcDurMs = srcDurSec * 1e3;
    const extraMs = Math.round(diffSec * 1e3);
    const lines = resp.lines;
    const regionWeights = [];
    const introMs = lines[0]?.startMs || 0;
    regionWeights.push(introMs >= 1500 ? Math.min(25e3, introMs) : 0);
    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i].startMs - lines[i - 1].endMs;
      regionWeights.push(gap >= 2200 ? gap : 0);
    }
    const rawOutro = Math.max(0, srcDurMs - (lines[lines.length - 1]?.endMs || srcDurMs));
    const outroWeight = Math.max(12e3, rawOutro);
    const totalWeight = regionWeights.reduce((a, b) => a + b, 0) + outroWeight;
    let cumulativeShiftMs = 0;
    const adaptedLines = lines.map((line, i) => {
      if (totalWeight > 0 && regionWeights[i] > 0) {
        cumulativeShiftMs += Math.round(regionWeights[i] / totalWeight * extraMs);
      }
      const sOff = cumulativeShiftMs;
      return {
        ...line,
        startMs: line.startMs + sOff,
        endMs: line.endMs + sOff,
        words: line.words.map((w) => ({
          ...w,
          startMs: w.startMs + sOff,
          endMs: w.endMs + sOff,
          syllables: w.syllables?.map((s) => ({
            ...s,
            startMs: s.startMs + sOff,
            endMs: s.endMs + sOff
          }))
        }))
      };
    });
    return {
      ...resp,
      lines: adaptedLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true
    };
  }
  if (diffSec < -5 && ratio >= 0.45) {
    const targetMaxMs = Math.max(1e4, Math.round((targetDuration - 1.5) * 1e3));
    if (lastLineEnd <= targetMaxMs) {
      return { ...resp, matchedDuration: Math.round(targetDuration) };
    }
    const fitScale = targetMaxMs / Math.max(1, lastLineEnd);
    const fittedLines = resp.lines.map((line) => ({
      ...line,
      startMs: scalePoint(line.startMs, fitScale),
      endMs: Math.max(scalePoint(line.startMs, fitScale) + 100, scalePoint(line.endMs, fitScale)),
      words: line.words.map((w) => {
        const ws = scalePoint(w.startMs, fitScale);
        const we = Math.max(ws + 40, scalePoint(w.endMs, fitScale));
        return {
          ...w,
          startMs: ws,
          endMs: we,
          syllables: w.syllables?.map((s) => {
            const ss = scalePoint(s.startMs, fitScale);
            const se = Math.max(ss + 25, scalePoint(s.endMs, fitScale));
            return { ...s, startMs: ss, endMs: se };
          })
        };
      })
    }));
    return {
      ...resp,
      lines: fittedLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true
    };
  }
  return resp;
}
function scoreLyricsCandidate(cand, wantTitle, wantArtist, targetDuration) {
  let score = 0;
  if (cand.syncType === "syllable") score += 520;
  else if (cand.syncType === "word") score += 420;
  else if (cand.syncType === "line" && !cand.estimatedSync) score += 260;
  else if (cand.syncType === "line" && cand.estimatedSync) score += 40;
  else if (cand.syncType === "plain") score += 10;
  const src = (cand.source || "").toLowerCase();
  if (src.includes("apple") || src.includes("betterlyrics")) score += 140;
  else if (src.includes("lyricsplus") || src.includes("musixmatch") || src.includes("spotify")) score += 110;
  else if (src.includes("lrclib")) score += 45;
  else if (src.includes("netease")) score += 25;
  const metaScore = scoreLyricTitleAndArtistMatch(cand.trackName, cand.artistName, wantTitle, wantArtist);
  score += metaScore;
  if (cand.lines.length >= 4) score += 30;
  if (targetDuration && targetDuration > 15 && cand.matchedDuration && cand.matchedDuration > 15) {
    const diff = Math.abs(cand.matchedDuration - targetDuration);
    if (diff <= 2.5) score += 260;
    else if (diff <= 6) score += 150;
    else if (diff <= 11) score += 40;
    else if (metaScore >= 140) score -= 50;
    else score -= Math.min(500, Math.round(diff * 15));
  }
  return score;
}
function isAcceptableLyricsMatch(cand, wantTitle, wantArtist, targetDuration) {
  if (!cand.found) return false;
  if (cand.lines.length === 0 && !cand.plainLyrics?.trim()) return false;
  const metaScore = scoreLyricTitleAndArtistMatch(cand.trackName, cand.artistName, wantTitle, wantArtist);
  if (metaScore < -180) return false;
  if (targetDuration && targetDuration > 15 && cand.matchedDuration && cand.matchedDuration > 15) {
    const diff = Math.abs(cand.matchedDuration - targetDuration);
    const maxMin = Math.max(15, Math.min(targetDuration, cand.matchedDuration));
    const ratio = Math.max(targetDuration, cand.matchedDuration) / maxMin;
    if (diff > Math.max(15, targetDuration * 0.28)) {
      if (!(metaScore >= 65 && ratio <= 3.2)) {
        return false;
      }
    }
  }
  return true;
}
async function fetchSingleQueryLyrics(params) {
  const cleanTitle2 = cleanTrackTitleForLyrics(params.searchTitle, params.searchArtist) || params.searchTitle;
  const baseTitle = stripVariantSuffixForBaseLyrics(cleanTitle2) || cleanTitle2;
  const firstArtist = params.searchArtist;
  const isVariantTrack = baseTitle.toLowerCase() !== cleanTitle2.toLowerCase() || isTempoScaledTitle(params.rawTitle);
  let targetDuration = (params.audioDuration && params.audioDuration > 0 ? params.audioDuration : void 0) || (params.duration && params.duration > 0 ? params.duration : void 0) || (params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : void 0);
  let canonicalStudioDuration = params.catalogDuration && params.catalogDuration > 15 ? params.catalogDuration : void 0;
  if ((!targetDuration || isVariantTrack) && baseTitle && firstArtist) {
    const lookedUpDur = await Promise.race([
      lookupCanonicalTrackDuration(baseTitle, firstArtist),
      new Promise((resolve) => setTimeout(() => resolve(void 0), 1600))
    ]);
    if (!canonicalStudioDuration && lookedUpDur) canonicalStudioDuration = lookedUpDur;
    if (!targetDuration && lookedUpDur) targetDuration = lookedUpDur;
  }
  const lookupDurForBase = isVariantTrack && canonicalStudioDuration ? canonicalStudioDuration : targetDuration;
  const [lpRes, blRes, lrcRes, neRes, lrcBaseRes] = await Promise.allSettled([
    capProvider(
      fetchFromLyricsPlus({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase
      }),
      2800
    ),
    capProvider(
      fetchFromBetterLyrics({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase
      }),
      2800
    ),
    capProvider(
      fetchFromLrcLib({
        rawTitle: params.searchTitle,
        rawArtist: params.searchArtist,
        cleanTitle: cleanTitle2,
        firstArtist,
        album: params.album,
        audioDuration: params.audioDuration || targetDuration,
        catalogDuration: params.catalogDuration || targetDuration
      }),
      2800
    ),
    capProvider(
      fetchFromNetEase({
        title: baseTitle,
        artist: firstArtist,
        duration: targetDuration
      }),
      2500
    ),
    isVariantTrack && firstArtist ? capProvider(
      fetchFromLrcLib({
        rawTitle: baseTitle,
        rawArtist: firstArtist,
        cleanTitle: baseTitle,
        firstArtist,
        album: params.album,
        audioDuration: canonicalStudioDuration,
        catalogDuration: canonicalStudioDuration
      }),
      2500
    ) : Promise.resolve(null)
  ]);
  const candidates = [];
  let lpRejected = false;
  for (const [idx, r] of [lpRes, blRes, lrcRes, neRes, lrcBaseRes].entries()) {
    if (r.status === "fulfilled" && r.value) {
      if (isAcceptableLyricsMatch(r.value, baseTitle, firstArtist, targetDuration)) {
        candidates.push(r.value);
      } else if (idx === 0) {
        lpRejected = true;
      }
    }
  }
  if (lpRejected) {
    const mxmCand = await capProvider(
      fetchFromLyricsPlus({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase,
        sourceList: "musixmatch,spotify,lyricsplus"
      }),
      2200
    );
    if (mxmCand && isAcceptableLyricsMatch(mxmCand, baseTitle, firstArtist, targetDuration)) {
      candidates.push(mxmCand);
    }
  }
  if (candidates.length > 0) {
    candidates.sort(
      (a, b) => scoreLyricsCandidate(b, baseTitle, firstArtist, targetDuration) - scoreLyricsCandidate(a, baseTitle, firstArtist, targetDuration)
    );
    const winner = candidates[0];
    if (winner.syncType !== "plain" && !winner.instrumental) {
      return adaptLyricsTimingToDuration(winner, params.rawTitle, targetDuration);
    }
    return winner;
  }
  return null;
}
async function fetchBestSyncedLyrics(params) {
  const rawTitle = String(params?.title || "").trim();
  const rawArtist = String(params?.artist || "").trim();
  const targetDuration = (params.audioDuration && params.audioDuration > 0 ? params.audioDuration : void 0) || (params.duration && params.duration > 0 ? params.duration : void 0) || (params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : void 0);
  const candidatePairs = getLyricsSearchCandidates(rawTitle, rawArtist);
  let bestCandidate = null;
  if (candidatePairs.length > 0) {
    const top = candidatePairs[0];
    const topRes = await fetchSingleQueryLyrics({
      searchTitle: top.title,
      searchArtist: top.artist,
      rawTitle,
      rawArtist,
      album: params.album,
      duration: params.duration,
      audioDuration: params.audioDuration,
      catalogDuration: params.catalogDuration
    });
    if (topRes && topRes.found && (topRes.lines.length > 0 || topRes.instrumental)) {
      bestCandidate = topRes;
    }
  }
  if (!bestCandidate && candidatePairs.length > 1) {
    const remaining = candidatePairs.slice(1, 4);
    for (const alt of remaining) {
      const altRes = await fetchSingleQueryLyrics({
        searchTitle: alt.title,
        searchArtist: alt.artist,
        rawTitle,
        rawArtist,
        album: params.album,
        duration: params.duration,
        audioDuration: params.audioDuration,
        catalogDuration: params.catalogDuration
      });
      if (altRes && altRes.found && (altRes.lines.length > 0 || altRes.instrumental)) {
        bestCandidate = altRes;
        break;
      }
    }
  }
  if (!bestCandidate && (!targetDuration || targetDuration <= 900)) {
    for (const cand of candidatePairs.slice(0, 3)) {
      if (!cand.artist || !cand.title) continue;
      try {
        const ovhResp = await fetch(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(cand.artist)}/${encodeURIComponent(cand.title)}`,
          { signal: AbortSignal.timeout(2e3) }
        );
        if (ovhResp.ok) {
          const ovh = await ovhResp.json();
          if (ovh?.lyrics?.trim()) {
            bestCandidate = {
              ok: true,
              found: true,
              syncType: "plain",
              trackName: cand.title,
              artistName: cand.artist,
              source: "Lyrics.ovh",
              matchedDuration: targetDuration,
              lines: [],
              plainLyrics: ovh.lyrics.trim()
            };
            break;
          }
        }
      } catch {
      }
    }
  }
  if (bestCandidate?.plainLyrics?.trim() && (!bestCandidate.lines || bestCandidate.lines.length === 0)) {
    const autoLines = buildAutoSyncedLinesFromPlain(
      bestCandidate.plainLyrics,
      targetDuration || bestCandidate.matchedDuration
    );
    if (autoLines.length > 0) {
      bestCandidate = {
        ...bestCandidate,
        syncType: "line",
        estimatedSync: true,
        adaptedToDuration: Boolean(targetDuration),
        source: `${bestCandidate.source || "Lyrics"} (Auto Sync)`,
        lines: autoLines
      };
    }
  }
  if (bestCandidate && bestCandidate.found) {
    return enrichLyricsWithTranslationAndRomanization(bestCandidate, {
      wantTranslation: Boolean(params.translate),
      wantRomanization: Boolean(params.romanize)
    });
  }
  return { ok: true, found: false, syncType: "none", lines: [] };
}
var UA4, LYRICSPLUS_BASES, DERIVATIVE_LYRIC_TAGS, ARTIST_ALIASES, NON_LATIN_REGEX, capProvider;
var init_lyricsEngine = __esm({
  "src/server/lyricsEngine.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_musicFallbackResolver();
    UA4 = "FrostHubMusic/1.0 (https://github.com/x8rr/music)";
    LYRICSPLUS_BASES = [
      "https://lyricsplus.binimum.org"
    ];
    __name(decodeXmlEntities, "decodeXmlEntities");
    __name(cleanTrackTitleForLyrics, "cleanTrackTitleForLyrics");
    __name(stripVariantSuffixForBaseLyrics, "stripVariantSuffixForBaseLyrics");
    __name(isTempoScaledTitle, "isTempoScaledTitle");
    __name(normLyricMatchText, "normLyricMatchText");
    DERIVATIVE_LYRIC_TAGS = [
      "karaoke",
      "tribute",
      "cover",
      "8d audio",
      "slowed",
      "reverb",
      "sped up",
      "sped-up",
      "speed up",
      "nightcore",
      "instrumental",
      "ringtone",
      "remix",
      "mashup",
      "bass boosted",
      "acapella",
      "a cappella",
      "remake",
      "bootleg",
      "1 hour",
      "parody"
    ];
    ARTIST_ALIASES = {
      ye: ["kanye west", "\xA5$"],
      "kanye west": ["ye", "\xA5$"],
      "\xA5$": ["kanye west", "ye"],
      "the weeknd": ["the weekend"],
      "the weekend": ["the weeknd"],
      nwa: ["n.w.a.", "n.w.a"],
      "n.w.a.": ["nwa"],
      "n.w.a": ["nwa"],
      "2pac": ["tupac", "tupac shakur"],
      tupac: ["2pac"],
      "snoop dogg": ["snoop doggy dogg"],
      "tyler the creator": ["tyler, the creator"],
      "tyler, the creator": ["tyler the creator"]
    };
    __name(getLyricsSearchCandidates, "getLyricsSearchCandidates");
    __name(scoreLyricTitleAndArtistMatch, "scoreLyricTitleAndArtistMatch");
    __name(parseClockDurationSec, "parseClockDurationSec");
    __name(parseTtmlTimestampMs, "parseTtmlTimestampMs");
    __name(splitWordIntoSyllables, "splitWordIntoSyllables");
    __name(attachSyllablesToLines, "attachSyllablesToLines");
    __name(synthesizeWordsForLine, "synthesizeWordsForLine");
    __name(groupSyllablesIntoWords, "groupSyllablesIntoWords");
    __name(fetchFromLyricsPlus, "fetchFromLyricsPlus");
    __name(stripTtmlBackgroundSpans, "stripTtmlBackgroundSpans");
    __name(parseAppleTtml, "parseAppleTtml");
    __name(fetchFromBetterLyrics, "fetchFromBetterLyrics");
    __name(unquoteYamlString, "unquoteYamlString");
    __name(parseLrcLibWordYaml, "parseLrcLibWordYaml");
    __name(parseTimestampMs, "parseTimestampMs");
    __name(parseEnhancedWords, "parseEnhancedWords");
    __name(parseStandardLrc, "parseStandardLrc");
    __name(hasLrcTimestampTags, "hasLrcTimestampTags");
    __name(mapLrcRecordToResponse, "mapLrcRecordToResponse");
    __name(fetchFromLrcLib, "fetchFromLrcLib");
    __name(fetchFromNetEase, "fetchFromNetEase");
    __name(lookupCanonicalTrackDuration, "lookupCanonicalTrackDuration");
    __name(buildAutoSyncedLinesFromPlain, "buildAutoSyncedLinesFromPlain");
    NON_LATIN_REGEX = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u0370-\u03ff]/;
    __name(enrichLyricsWithTranslationAndRomanization, "enrichLyricsWithTranslationAndRomanization");
    __name(adaptLyricsTimingToDuration, "adaptLyricsTimingToDuration");
    __name(scoreLyricsCandidate, "scoreLyricsCandidate");
    __name(isAcceptableLyricsMatch, "isAcceptableLyricsMatch");
    capProvider = /* @__PURE__ */ __name((p, ms = 3200) => Promise.race([
      p.catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), ms))
    ]), "capProvider");
    __name(fetchSingleQueryLyrics, "fetchSingleQueryLyrics");
    __name(fetchBestSyncedLyrics, "fetchBestSyncedLyrics");
  }
});

// src/server/x8rrMusicWorker.ts
function isDisallowedHost2(rawHost) {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host === "0.0.0.0" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fe80:|fc|fd)/.test(host)) return true;
  return false;
}
function assertSafeUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Bad protocol");
  if (isDisallowedHost2(u.hostname)) throw new Error("Disallowed host");
  return u;
}
function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Range, Content-Type, Accept"
    }
  });
}
function artProxy(raw) {
  if (!raw) return null;
  return raw.startsWith("/api/music/art?") ? raw : `/api/music/art?u=${encodeURIComponent(raw)}`;
}
function norm(s) {
  return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").toLowerCase().replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric)[^)]*\)/gi, " ").replace(/\[[^\]]*\]/g, " ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function cleanTitle(title2) {
  return String(title2 || "").replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, "").replace(/\s*\[(explicit|clean|remastered|deluxe|bonus track)\]/gi, "").replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit)/gi, "").replace(/\s+/g, " ").trim();
}
function scoreQueryRelevance(title2, artist, source, query) {
  const qNorm = norm(query);
  const tNorm = norm(title2);
  const aNorm = norm(artist);
  if (!qNorm) return 0;
  let score = 0;
  if (tNorm === qNorm) score += 75;
  else if (`${aNorm} ${tNorm}` === qNorm || `${tNorm} ${aNorm}` === qNorm) score += 88;
  else if (tNorm.includes(qNorm) || qNorm.includes(tNorm)) score += 48;
  const qWords = qNorm.split(" ").filter((w) => w.length > 1);
  if (qWords.length > 0) {
    const combined = `${tNorm} ${aNorm}`;
    const matched = qWords.filter((w) => combined.includes(w)).length;
    score += Math.round(matched / qWords.length * 44);
  }
  const cLow = `${title2} ${artist}`.toLowerCase();
  const qLow = query.toLowerCase();
  for (const spam of [
    "karaoke",
    "tribute",
    "cover",
    "8d audio",
    "3d audio",
    "slowed",
    "reverb",
    "sped up",
    "sped-up",
    "nightcore",
    "instrumental",
    "ringtone",
    "remix",
    "mashup",
    "remake",
    "bootleg",
    "1 hour",
    "type beat",
    "reaction",
    "credits",
    "end credit",
    "pilot",
    "live",
    "concert",
    "fortnite",
    "lofi",
    "lo-fi",
    "parody"
  ]) {
    if (cLow.includes(spam) && !qLow.includes(spam)) score -= 90;
  }
  if (source === "ytm") score += 12;
  return score;
}
async function searchYtm(q, limit = 16, songsOnly = true) {
  try {
    const r = await fetch("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": UA5,
        "X-Youtube-Client-Name": "67",
        "X-Youtube-Client-Version": "1.20250101.01.00",
        Origin: "https://music.youtube.com",
        Referer: "https://music.youtube.com/"
      },
      body: JSON.stringify({
        context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20250101.01.00", hl: "en", gl: "US" } },
        query: q,
        ...songsOnly ? { params: YTM_SONGS_PARAMS } : {}
      })
    });
    if (!r.ok) return [];
    const d = await r.json();
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    const walk = /* @__PURE__ */ __name((node) => {
      if (!node || typeof node !== "object" || out.length >= limit) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node;
      const it = obj.musicResponsiveListItemRenderer;
      if (it) {
        const vid = it?.playlistItemData?.videoId || it?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId || it?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.navigationEndpoint?.watchEndpoint?.videoId;
        if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid) && !seen.has(vid)) {
          seen.add(vid);
          const cols = it.flexColumns || [];
          const title2 = (cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x) => x.text).join("").trim() || "Untitled";
          const metaParts = [];
          for (const mr of cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []) {
            const t = String(mr.text || "").trim();
            if (t && t !== "\u2022") metaParts.push(t);
          }
          let artist = metaParts.find((p) => !isBogusArtistName(p)) || "Music Artist";
          let albumTitle = "";
          let duration = 0;
          for (const p of metaParts) {
            const dm = p.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
            if (dm) duration = dm[3] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : Number(dm[1]) * 60 + Number(dm[2]);
          }
          const artistIdx = metaParts.indexOf(artist);
          if (artistIdx >= 0 && metaParts[artistIdx + 1] && !isBogusArtistName(metaParts[artistIdx + 1])) {
            albumTitle = metaParts[artistIdx + 1];
          }
          const thumbs = it?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          const cover = artProxy(rawThumb.replace(/=w\d+-h\d+/, "=w544-h544"));
          out.push({
            id: `ytm:${vid}`,
            ytmId: vid,
            title: title2,
            artist,
            artists: [{ name: artist }],
            album: albumTitle ? { title: albumTitle, cover } : void 0,
            duration,
            explicit: Boolean(it?.badges?.some((b) => String(b?.musicInlineBadgeRenderer?.icon?.iconType || "").includes("EXPLICIT"))),
            cover,
            source: "ytm"
          });
        }
      }
      const vr = obj.videoRenderer || obj.compactVideoRenderer;
      if (vr) {
        const vid = vr.videoId;
        if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid) && !seen.has(vid)) {
          seen.add(vid);
          let title2 = vr?.title?.runs?.[0]?.text || vr?.title?.simpleText || "Untitled";
          const candidateRuns = [
            ...vr?.ownerText?.runs || [],
            ...vr?.longBylineText?.runs || [],
            ...vr?.shortBylineText?.runs || []
          ];
          let artist = candidateRuns.map((run) => String(run?.text || "").trim()).find((txt) => txt && txt !== "\u2022" && !isBogusArtistName(txt)) || "";
          if (!artist) {
            const dashMatch = title2.match(/^([^-–—]{2,40})\s*[-–—]\s+(.+)$/);
            if (dashMatch) {
              artist = dashMatch[1].trim();
              title2 = dashMatch[2].trim();
            } else {
              artist = "Music Artist";
            }
          }
          const lengthText = vr?.lengthText?.simpleText || "";
          let duration = 0;
          const dm = lengthText.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
          if (dm) duration = dm[3] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : Number(dm[1]) * 60 + Number(dm[2]);
          const cover = artProxy(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
          out.push({
            id: `ytm:${vid}`,
            ytmId: vid,
            title: title2,
            artist,
            artists: [{ name: artist }],
            duration,
            explicit: false,
            cover,
            source: "ytm"
          });
        }
      }
      for (const v of Object.values(obj)) walk(v);
    }, "walk");
    walk(d);
    return out;
  } catch {
    return [];
  }
}
async function searchSc(q, limit = 16) {
  const scItems = await searchSoundCloudTracks(q, limit);
  return scItems.map((tr) => ({
    id: tr.id,
    scId: tr.scId,
    title: tr.title,
    artist: tr.artist,
    artists: [{ name: tr.artist }],
    duration: tr.duration,
    explicit: false,
    cover: artProxy(tr.cover),
    source: "soundcloud"
  }));
}
async function findStrictYtmCandidates(title2, artist, duration) {
  if (!title2) return { ordered: [], durationById: {}, bestScore: 0 };
  const topicQuery = artist ? `${artist} - ${title2} Topic` : `${title2} Topic`;
  const officialAudioQuery = artist ? `${artist} - ${title2} Official Audio` : `${title2} Official Audio`;
  const baseQuery = artist ? `${title2} ${artist}` : title2;
  const [topicHits, audioHits, baseHits] = await Promise.all([
    searchYtm(topicQuery, 8, true),
    searchYtm(officialAudioQuery, 6, true),
    searchYtm(baseQuery, 8, true)
  ]);
  let hits = [...topicHits, ...audioHits, ...baseHits];
  if (!hits.length) hits = await searchYtm(baseQuery, 8, false);
  const deduped = /* @__PURE__ */ new Map();
  for (const h of hits) {
    if (h.ytmId && !deduped.has(h.ytmId)) deduped.set(h.ytmId, h);
  }
  const scored = Array.from(deduped.values()).map((h) => ({
    ytmId: h.ytmId,
    duration: Number(h.duration || 0),
    score: scoreAudioCandidate(h.title, h.artist, h.duration, title2, artist, duration)
  })).filter((x) => x.score >= 68).sort((a, b) => b.score - a.score);
  const durById = {};
  const ord = [];
  for (const s of scored) {
    if (s.duration > 0) durById[s.ytmId] = Math.round(s.duration);
    if (!ord.includes(s.ytmId)) ord.push(s.ytmId);
  }
  return { ordered: ord, durationById: durById, bestScore: scored[0]?.score ?? 0 };
}
async function handleMusicWorkerRequest(request, subPath, env2) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "*" } });
  }
  const url = new URL(request.url);
  const clean = subPath.replace(/^\/+|\/+$/g, "");
  const parts = clean.split("/").filter(Boolean);
  try {
    if (clean === "source") return jsonRes({ sources: ["ytm", "soundcloud"], primaryAudio: "ytm", unrestricted: true, wordSyncLyrics: true });
    if (clean === "ping") return jsonRes({ ok: true, timestamp: Date.now() });
    if (clean === "browse") {
      const [scSpotlight, ...ytmShelves] = await Promise.all([
        searchSc("trending hip hop pop electronic", 16).catch(() => []),
        ...BROWSE_PLAYLISTS.map(async (meta) => ({
          key: meta.key,
          title: meta.title,
          tracks: await searchYtm(meta.query, 18, true).catch(() => [])
        }))
      ]);
      let shelves = [
        ...ytmShelves,
        ...scSpotlight.length > 0 ? [{ key: "spotlight", title: "Spotlight", tracks: scSpotlight }] : []
      ].filter((s) => s.tracks.length > 0);
      if (shelves.length < 2) {
        const [scPop, scRap, saavnHits, itunesHits] = await Promise.all([
          searchSc("top pop hits", 16).catch(() => []),
          searchSc("hip hop rap hits", 16).catch(() => []),
          searchSaavnTracks("top hits", 16).catch(() => []),
          searchItunesTracks("top hits 2025", 16).catch(() => [])
        ]);
        if (scPop.length > 0) shelves.push({ key: "sc-pop", title: "Pop & Charts", tracks: scPop });
        if (scRap.length > 0) shelves.push({ key: "sc-hiphop", title: "Hip-Hop & Rap", tracks: scRap });
        if (saavnHits.length > 0) {
          shelves.push({
            key: "global-top",
            title: "Today's Top Hits",
            tracks: saavnHits.map((t) => ({ ...t, cover: artProxy(t.cover) }))
          });
        }
        if (itunesHits.length > 0) {
          shelves.push({
            key: "charts-now",
            title: "Trending Now",
            tracks: itunesHits.map((t) => ({ ...t, cover: artProxy(t.cover) }))
          });
        }
      }
      return jsonRes({ shelves, albums: [] });
    }
    if (clean === "search") {
      const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
      if (!q) return jsonRes({ tracks: [], albums: [], artists: [] });
      const limit = Math.min(35, Math.max(5, Number(url.searchParams.get("limit")) || 24));
      const [ytmSongs, ytmGeneral, scList] = await Promise.all([
        searchYtm(q, limit, true),
        searchYtm(q, 8, false),
        searchSc(q, limit)
      ]);
      const dedupeById = /* @__PURE__ */ __name((list) => {
        const seen = /* @__PURE__ */ new Set();
        const out = [];
        for (const t of list) {
          if (t.id && !seen.has(t.id)) {
            seen.add(t.id);
            out.push(t);
          }
        }
        return out;
      }, "dedupeById");
      let combined = dedupeById([...ytmSongs, ...ytmGeneral, ...scList]);
      if (combined.length < 6) {
        const [saavnHits, itunesHits] = await Promise.all([
          searchSaavnTracks(q, 14).catch(() => []),
          searchItunesTracks(q, 14).catch(() => [])
        ]);
        combined = dedupeById([
          ...combined,
          ...[...saavnHits, ...itunesHits].map((t) => ({ ...t, cover: artProxy(t.cover) }))
        ]);
      }
      if (combined.length === 0) {
        const words = q.replace(/[^a-zA-Z0-9\s]/g, " ").trim().split(/\s+/).filter((w) => w.length > 1);
        const broadQ = words.slice(0, Math.min(3, words.length)).join(" ") || q;
        const [bYtm, bSc, bItunes] = await Promise.all([
          searchYtm(broadQ, 12, false).catch(() => []),
          searchSc(broadQ, 12).catch(() => []),
          searchItunesTracks(broadQ, 12).catch(() => [])
        ]);
        combined = dedupeById([
          ...bYtm,
          ...bSc,
          ...bItunes.map((t) => ({ ...t, cover: artProxy(t.cover) }))
        ]);
      }
      const tracks = combined.map((t) => ({ t, s: scoreQueryRelevance(t.title, t.artist, t.source, q) })).sort((a, b) => b.s - a.s).map((x) => x.t).slice(0, limit);
      return jsonRes({ tracks, albums: [], artists: [] });
    }
    if (parts[0] === "album" && parts[1]) {
      if (parts[2] === "similar") return jsonRes({ albums: [] });
      const rawId = decodeURIComponent(parts[1]).trim();
      const [yTracks, sTracks] = await Promise.all([
        searchYtm(rawId, 18, true),
        searchSc(rawId, 8)
      ]);
      const tracks = [...yTracks, ...sTracks].slice(0, 24);
      const segs = rawId.split(" - ");
      const artist = segs.length > 1 ? segs[0].trim() : tracks[0]?.artist || "Various Artists";
      const title2 = segs.length > 1 ? segs.slice(1).join(" - ").trim() : rawId;
      return jsonRes({
        album: { id: encodeURIComponent(rawId), title: title2, artist, cover: tracks[0]?.cover || null },
        tracks
      });
    }
    if (parts[0] === "artist" && parts[1]) {
      if (parts[2] === "similar") return jsonRes({ artists: [] });
      const artistName = decodeURIComponent(parts[1]).trim();
      const [yTracks, sTracks] = await Promise.all([
        searchYtm(artistName, 18, true),
        searchSc(artistName, 10)
      ]);
      const aNorm = norm(artistName);
      const filtered = [...yTracks, ...sTracks].filter((t) => {
        const ta = norm(t.artist);
        return !aNorm || ta.includes(aNorm) || aNorm.includes(ta);
      });
      const topTracks = (filtered.length > 0 ? filtered : [...yTracks, ...sTracks]).slice(0, 24);
      return jsonRes({
        artist: { id: encodeURIComponent(artistName), name: artistName, picture: topTracks[0]?.cover || null },
        topTracks,
        albums: [],
        epsAndSingles: []
      });
    }
    if (clean === "lookup/album") {
      const artist = (url.searchParams.get("artist") || "").trim();
      const title2 = (url.searchParams.get("title") || "").trim();
      if (!title2) return jsonRes({ error: "Missing title" }, 400);
      return jsonRes({ id: encodeURIComponent(`${artist ? `${artist} - ` : ""}${title2}`.trim()) });
    }
    if (clean === "lookup/artist") {
      const name = (url.searchParams.get("name") || "").trim();
      if (!name) return jsonRes({ error: "Missing name" }, 400);
      return jsonRes({ id: encodeURIComponent(name) });
    }
    if (clean === "art") {
      const u = assertSafeUrl(url.searchParams.get("u") || "");
      if (!ALLOWED_ART_SUFFIXES.some((s) => u.hostname.toLowerCase().endsWith(s) || u.hostname.toLowerCase() === s.slice(1))) {
        return new Response("Forbidden", { status: 403 });
      }
      const up = await fetch(u.href, { headers: { "User-Agent": UA5 } });
      return new Response(up.body, {
        status: up.status,
        headers: { "Content-Type": up.headers.get("content-type") || "image/jpeg", "Cache-Control": "public, max-age=86400", "Cross-Origin-Resource-Policy": "cross-origin" }
      });
    }
    if (clean === "resolve") {
      const id = (url.searchParams.get("id") || "").trim();
      const rawScId = (url.searchParams.get("scId") || "").trim() || (id.startsWith("sc:") ? id.slice(3).trim() : "");
      const rawYtmId = (url.searchParams.get("ytmId") || "").trim() || (id.startsWith("ytm:") ? id.slice(4).trim() : "");
      const ytmId = /^[a-zA-Z0-9_-]{6,20}$/.test(rawYtmId) ? rawYtmId : "";
      const title2 = cleanTitle(url.searchParams.get("title") || "");
      const rawArtist = url.searchParams.get("artist") || "";
      const cleanArtist = isBogusArtistName(rawArtist) ? "" : rawArtist;
      const artist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
      const duration = url.searchParams.get("duration") ? Number(url.searchParams.get("duration")) : void 0;
      const ytHintQs = `${title2 ? `&title=${encodeURIComponent(title2)}` : ""}${artist ? `&artist=${encodeURIComponent(artist)}` : ""}${duration && duration > 0 ? `&duration=${Math.round(duration)}` : ""}`;
      if (rawScId && /^\d+$/.test(rawScId)) {
        const [exactSc, directBackups, ytmBackup] = await Promise.all([
          resolveSoundCloudTrackById(rawScId).catch(() => null),
          title2 ? resolveNonYoutubeFallbackAudio({ title: title2, artist, duration }).catch(() => null) : Promise.resolve(null),
          findStrictYtmCandidates(title2, artist, duration).catch(() => ({
            ordered: [],
            durationById: {},
            bestScore: 0
          }))
        ]);
        const strictAlts = ytmBackup.bestScore >= 70 ? ytmBackup.ordered.slice(0, 3) : [];
        const extraDirectFallbacks = directBackups ? [
          { url: directBackups.streamUrl, isHls: directBackups.isHls, source: directBackups.source, matchedDuration: directBackups.matchedDuration },
          ...directBackups.fallbackStreams || []
        ] : [];
        if (exactSc?.url) {
          const exactStreamUrl = `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || "audio/mpeg")}`;
          return jsonRes({
            ok: true,
            streamUrl: exactStreamUrl,
            isHls: exactSc.isHls,
            kind: "direct",
            source: "soundcloud",
            scId: rawScId,
            altYtmIds: strictAlts,
            fallbackStreams: extraDirectFallbacks.filter((f) => f.url !== exactStreamUrl),
            altDurations: ytmBackup.durationById,
            matchedDuration: exactSc.matchedDuration || (duration && duration > 0 ? Math.round(duration) : void 0),
            bitrate: exactSc.isHls ? "SoundCloud HLS" : "SoundCloud MP3"
          });
        }
        if (directBackups?.streamUrl) {
          return jsonRes({
            ok: true,
            streamUrl: directBackups.streamUrl,
            isHls: directBackups.isHls,
            kind: "direct",
            source: directBackups.source,
            scId: rawScId,
            altYtmIds: strictAlts,
            fallbackStreams: directBackups.fallbackStreams || [],
            altDurations: ytmBackup.durationById,
            matchedDuration: directBackups.matchedDuration || (duration && duration > 0 ? Math.round(duration) : void 0),
            bitrate: directBackups.bitrate
          });
        }
        if (strictAlts.length > 0) {
          const vid = strictAlts[0];
          const cobaltAlt = hasPrivateCobaltConfigured(env2) ? await resolveCobaltAudio(vid, env2).catch(() => null) : null;
          if (cobaltAlt?.url) {
            return jsonRes({
              ok: true,
              ytmId: vid,
              altYtmIds: strictAlts.slice(1),
              altDurations: ytmBackup.durationById,
              matchedDuration: ytmBackup.durationById[vid] || (duration && duration > 0 ? Math.round(duration) : void 0),
              streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltAlt.url)}&ct=${encodeURIComponent(cobaltAlt.contentType || "audio/mpeg")}`,
              isHls: false,
              kind: "direct",
              source: "cobalt",
              bitrate: "Cobalt MP3"
            });
          }
          return jsonRes({
            ok: true,
            ytmId: vid,
            altYtmIds: strictAlts.slice(1),
            altDurations: ytmBackup.durationById,
            matchedDuration: ytmBackup.durationById[vid] || (duration && duration > 0 ? Math.round(duration) : void 0),
            streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
            kind: "ytm",
            source: "ytm",
            bitrate: "YouTube Music"
          });
        }
      }
      if (ytmId) {
        const [fastAudio, cobaltStream, altSearch] = await Promise.all([
          title2 ? resolveNonYoutubeFallbackAudio({ title: title2, artist, duration }).catch(() => null) : Promise.resolve(null),
          hasPrivateCobaltConfigured(env2) ? resolveCobaltAudio(ytmId, env2).catch(() => null) : Promise.resolve(null),
          title2 ? findStrictYtmCandidates(title2, artist, duration).catch(() => ({
            ordered: [],
            durationById: {},
            bestScore: 0
          })) : Promise.resolve({ ordered: [], durationById: {}, bestScore: 0 })
        ]);
        const alts = altSearch.ordered.filter((v) => v !== ytmId).slice(0, 3);
        const primaryDur = (duration && duration > 0 ? Math.round(duration) : void 0) || fastAudio?.matchedDuration || altSearch.durationById[ytmId];
        const cobaltFallbackUrl = cobaltStream?.url ? `/api/music/stream?u=${encodeURIComponent(cobaltStream.url)}&ct=${encodeURIComponent(cobaltStream.contentType || "audio/mpeg")}` : null;
        if (fastAudio?.streamUrl) {
          const fallbacks = [
            ...fastAudio.fallbackStreams || [],
            ...cobaltFallbackUrl ? [{ url: cobaltFallbackUrl, isHls: false, source: "cobalt", matchedDuration: primaryDur }] : []
          ];
          return jsonRes({
            ok: true,
            ytmId,
            altYtmIds: alts,
            fallbackStreams: fallbacks,
            altDurations: altSearch.durationById,
            matchedDuration: primaryDur,
            streamUrl: fastAudio.streamUrl,
            isHls: fastAudio.isHls,
            kind: "direct",
            source: fastAudio.source,
            bitrate: fastAudio.bitrate
          });
        }
        if (cobaltFallbackUrl) {
          return jsonRes({
            ok: true,
            ytmId,
            altYtmIds: alts,
            fallbackStreams: [],
            altDurations: altSearch.durationById,
            matchedDuration: primaryDur,
            streamUrl: cobaltFallbackUrl,
            isHls: false,
            kind: "direct",
            source: "cobalt",
            bitrate: "Cobalt MP3"
          });
        }
        return jsonRes({
          ok: true,
          ytmId,
          altYtmIds: alts,
          fallbackStreams: [],
          altDurations: altSearch.durationById,
          matchedDuration: primaryDur,
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(ytmId)}&audio=1${ytHintQs}`,
          kind: "ytm",
          source: "ytm",
          bitrate: "YouTube Music"
        });
      }
      const [scFb, ytmHits] = await Promise.all([
        resolveNonYoutubeFallbackAudio({ title: title2, artist, duration }).catch(() => null),
        findStrictYtmCandidates(title2, artist, duration).catch(() => ({
          ordered: [],
          durationById: {},
          bestScore: 0
        }))
      ]);
      const primaryYtmId = ytmHits.ordered[0];
      if (scFb?.streamUrl) {
        return jsonRes({
          ok: true,
          ytmId: primaryYtmId,
          altYtmIds: ytmHits.ordered.slice(1, 3),
          fallbackStreams: scFb.fallbackStreams || [],
          altDurations: ytmHits.durationById,
          streamUrl: scFb.streamUrl,
          isHls: scFb.isHls,
          kind: "direct",
          source: scFb.source,
          bitrate: scFb.bitrate,
          matchedDuration: scFb.matchedDuration || (primaryYtmId ? ytmHits.durationById[primaryYtmId] : void 0) || (duration && duration > 0 ? Math.round(duration) : void 0)
        });
      }
      if (primaryYtmId && hasPrivateCobaltConfigured(env2)) {
        const cobaltMeta = await resolveCobaltAudio(primaryYtmId, env2).catch(() => null);
        if (cobaltMeta?.url) {
          return jsonRes({
            ok: true,
            ytmId: primaryYtmId,
            altYtmIds: ytmHits.ordered.slice(1, 3),
            fallbackStreams: [],
            altDurations: ytmHits.durationById,
            streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltMeta.url)}&ct=${encodeURIComponent(cobaltMeta.contentType || "audio/mpeg")}`,
            isHls: false,
            kind: "direct",
            source: "cobalt",
            bitrate: "Cobalt MP3",
            matchedDuration: ytmHits.durationById[primaryYtmId] || (duration && duration > 0 ? Math.round(duration) : void 0)
          });
        }
      }
      if (primaryYtmId) {
        return jsonRes({
          ok: true,
          ytmId: primaryYtmId,
          altYtmIds: ytmHits.ordered.slice(1, 3),
          fallbackStreams: [],
          altDurations: ytmHits.durationById,
          matchedDuration: ytmHits.durationById[primaryYtmId] || (duration && duration > 0 ? Math.round(duration) : void 0),
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(primaryYtmId)}&audio=1${ytHintQs}`,
          kind: "ytm",
          source: "ytm",
          bitrate: "YouTube Music"
        });
      }
      if (title2) {
        const broadDirect = artist ? await resolveNonYoutubeFallbackAudio({ title: title2, artist: "", duration }).catch(() => null) : null;
        if (broadDirect?.streamUrl) {
          return jsonRes({
            ok: true,
            streamUrl: broadDirect.streamUrl,
            isHls: broadDirect.isHls,
            kind: "direct",
            source: broadDirect.source,
            fallbackStreams: broadDirect.fallbackStreams || [],
            matchedDuration: broadDirect.matchedDuration || (duration && duration > 0 ? Math.round(duration) : void 0),
            bitrate: broadDirect.bitrate
          });
        }
        const broadQ = `${title2} ${artist}`.trim();
        const [broadYtm, broadSc] = await Promise.all([
          searchYtm(broadQ, 6, true).catch(() => []),
          searchSc(broadQ, 6).catch(() => [])
        ]);
        const cleanHit = broadSc.find((t) => !/karaoke|slowed|reverb|8d audio|nightcore|cover/i.test(t.title)) || broadYtm.find((t) => !/karaoke|slowed|reverb|8d audio|nightcore|cover/i.test(t.title)) || broadSc[0] || broadYtm[0];
        if (cleanHit) {
          if (cleanHit.source === "soundcloud" || cleanHit.scId) {
            const exactSc = await resolveSoundCloudTrackById(cleanHit.scId || cleanHit.id).catch(() => null);
            if (exactSc?.url) {
              return jsonRes({
                ok: true,
                streamUrl: `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || "audio/mpeg")}`,
                isHls: exactSc.isHls,
                kind: "direct",
                source: "soundcloud",
                scId: cleanHit.scId || String(cleanHit.id).replace(/^sc:/, ""),
                matchedDuration: exactSc.matchedDuration || (cleanHit.duration > 0 ? cleanHit.duration : void 0),
                bitrate: exactSc.isHls ? "SoundCloud HLS" : "SoundCloud MP3"
              });
            }
          }
          const vid = cleanHit.ytmId || (String(cleanHit.id).startsWith("ytm:") ? String(cleanHit.id).slice(4) : "");
          if (vid) {
            return jsonRes({
              ok: true,
              ytmId: vid,
              streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
              kind: "ytm",
              source: "ytm",
              matchedDuration: cleanHit.duration > 0 ? cleanHit.duration : void 0,
              bitrate: "YouTube Music"
            });
          }
        }
      }
      return jsonRes({ ok: false, error: "Track could not be matched cleanly" }, 404);
    }
    if (clean === "fallback") {
      const scId = (url.searchParams.get("scId") || "").trim() || void 0;
      const title2 = cleanTitle(url.searchParams.get("title") || "") || (url.searchParams.get("title") || "").trim();
      const artist = (url.searchParams.get("artist") || "").trim();
      const duration = url.searchParams.get("duration") ? Number(url.searchParams.get("duration")) : void 0;
      if (!title2 && !scId) return jsonRes({ ok: false, error: "Missing track metadata" }, 400);
      const fb = await resolveNonYoutubeFallbackAudio({ scId, title: title2, artist, duration });
      if (!fb) return jsonRes({ ok: false, error: "No matching SoundCloud stream found" }, 404);
      return jsonRes({ ok: true, ...fb });
    }
    if (clean === "stream") {
      const rawTarget = (url.searchParams.get("u") || "").trim();
      const ctHint = (url.searchParams.get("ct") || "").trim();
      if (rawTarget.startsWith("/api/")) {
        return Response.redirect(`${url.origin}${rawTarget}`, 302);
      }
      if (!rawTarget) return new Response("Missing target URL", { status: 400 });
      const parsed = assertSafeUrl(rawTarget);
      const isTunnel = isCobaltTunnelUrl(parsed.href);
      if (request.method === "HEAD" && isTunnel) {
        return new Response(null, {
          status: 200,
          headers: {
            "Content-Type": ctHint || "audio/mpeg",
            "Accept-Ranges": "none",
            "Access-Control-Allow-Origin": "*",
            "Cross-Origin-Resource-Policy": "cross-origin"
          }
        });
      }
      const baseHeaders = { "User-Agent": UA5, Accept: "*/*" };
      if (parsed.hostname.endsWith("sndcdn.com") || parsed.hostname.endsWith("soundcloud.com")) {
        baseHeaders["Referer"] = "https://soundcloud.com/";
        baseHeaders["Origin"] = "https://soundcloud.com";
      }
      const range = request.headers.get("range");
      const reqHeaders = range && !isTunnel ? { ...baseHeaders, Range: range } : { ...baseHeaders };
      let upstream = await fetch(parsed.href, { headers: reqHeaders, redirect: "follow" });
      if ((upstream.status === 416 || upstream.status === 403 || upstream.status === 400 || isTunnel && upstream.status >= 400) && reqHeaders["Range"]) {
        try {
          await upstream.body?.cancel();
        } catch {
        }
        upstream = await fetch(parsed.href, { headers: baseHeaders, redirect: "follow" });
      }
      if (!upstream.ok && upstream.status !== 206) {
        try {
          await upstream.body?.cancel();
        } catch {
        }
        return new Response(`Upstream HTTP ${upstream.status}`, { status: upstream.status });
      }
      const rawCt = String(upstream.headers.get("content-type") || "").trim();
      const ct = !rawCt || rawCt.toLowerCase().startsWith("application/octet-stream") ? ctHint || (isTunnel ? "audio/mpeg" : "audio/mp4") : rawCt;
      const isPlaylist = /mpegurl/i.test(ct) || parsed.pathname.toLowerCase().endsWith(".m3u8") || upstream.url && new URL(upstream.url).pathname.toLowerCase().endsWith(".m3u8");
      if (isPlaylist) {
        const rawText = await upstream.text();
        if (rawText.includes("#EXTM3U")) {
          const rewritten = rewriteAudioHlsPlaylist(rawText, upstream.url || parsed.href);
          return new Response(rewritten, {
            status: 200,
            headers: {
              "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
              "Cache-Control": "no-store",
              "Access-Control-Allow-Origin": "*",
              "Cross-Origin-Resource-Policy": "cross-origin"
            }
          });
        }
        return new Response("Invalid HLS playlist", { status: 502 });
      }
      const lowCt = ct.toLowerCase();
      if (lowCt.includes("text/html") || lowCt.includes("application/json") || lowCt.includes("text/plain")) {
        try {
          await upstream.body?.cancel();
        } catch {
        }
        return new Response("Upstream returned non-audio content", { status: 502 });
      }
      const outHeaders = new Headers({
        "Content-Type": ct,
        "Accept-Ranges": upstream.status === 206 ? "bytes" : isTunnel ? "none" : upstream.headers.get("accept-ranges") || "bytes",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-transform, no-store",
        "Cross-Origin-Resource-Policy": "cross-origin"
      });
      const cl = upstream.headers.get("content-length");
      if (cl) outHeaders.set("Content-Length", cl);
      const cr = upstream.headers.get("content-range");
      if (cr) outHeaders.set("Content-Range", cr);
      if (request.method === "HEAD") {
        try {
          await upstream.body?.cancel();
        } catch {
        }
        return new Response(null, { status: 200, headers: outHeaders });
      }
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders
      });
    }
    if (clean === "lyrics") {
      const title2 = (url.searchParams.get("title") || "").trim().slice(0, 200);
      const artist = (url.searchParams.get("artist") || "").trim().slice(0, 200);
      if (!title2 || !artist) {
        return jsonRes({ ok: false, found: false, syncType: "none", lines: [], error: "Missing title or artist" }, 400);
      }
      const album = (url.searchParams.get("album") || "").trim().slice(0, 200) || void 0;
      const duration = url.searchParams.get("duration") ? Number(url.searchParams.get("duration")) : void 0;
      const audioDuration = url.searchParams.get("audioDuration") ? Number(url.searchParams.get("audioDuration")) : void 0;
      const catalogDuration = url.searchParams.get("catalogDuration") ? Number(url.searchParams.get("catalogDuration")) : void 0;
      const translate = url.searchParams.get("translate") === "1" || url.searchParams.get("translate") === "true";
      const romanize = url.searchParams.get("romanize") === "1" || url.searchParams.get("romanize") === "true";
      const result = await fetchBestSyncedLyrics({
        title: title2,
        artist,
        album,
        duration,
        audioDuration,
        catalogDuration,
        translate,
        romanize
      });
      return jsonRes(result);
    }
    return jsonRes({ error: `Unknown music route: ${clean}` }, 404);
  } catch (err) {
    return jsonRes({ error: err?.message || "Music endpoint failed" }, 502);
  }
}
var UA5, YTM_SONGS_PARAMS, BROWSE_PLAYLISTS, ALLOWED_ART_SUFFIXES;
var init_x8rrMusicWorker = __esm({
  "src/server/x8rrMusicWorker.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_musicFallbackResolver();
    init_lyricsEngine();
    UA5 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    YTM_SONGS_PARAMS = "EgWKAQIIAWoKEAkQBRALEAoQBA==";
    BROWSE_PLAYLISTS = [
      { key: "hits", title: "Today's Top Hits", query: "Top Hits 2025 2026 official audio" },
      { key: "pop", title: "Pop Hits", query: "Pop Hits official audio" },
      { key: "hiphop", title: "Hip-Hop & Rap", query: "Hip Hop Rap hits official audio" },
      { key: "rnb", title: "R&B & Soul", query: "R&B Soul hits official audio" },
      { key: "rock", title: "Rock Anthems", query: "Rock hits anthems official audio" },
      { key: "electronic", title: "Electronic & Dance", query: "Electronic Dance hits" }
    ];
    ALLOWED_ART_SUFFIXES = [
      ".ytimg.com",
      ".googleusercontent.com",
      ".ggpht.com",
      ".sndcdn.com",
      ".saavncdn.com",
      ".mzstatic.com"
    ];
    __name(isDisallowedHost2, "isDisallowedHost");
    __name(assertSafeUrl, "assertSafeUrl");
    __name(jsonRes, "jsonRes");
    __name(artProxy, "artProxy");
    __name(norm, "norm");
    __name(cleanTitle, "cleanTitle");
    __name(scoreQueryRelevance, "scoreQueryRelevance");
    __name(searchYtm, "searchYtm");
    __name(searchSc, "searchSc");
    __name(findStrictYtmCandidates, "findStrictYtmCandidates");
    __name(handleMusicWorkerRequest, "handleMusicWorkerRequest");
  }
});

// functions/api/music/[[path]].ts
var path_exports7 = {};
__export(path_exports7, {
  onRequest: () => onRequest15
});
async function onRequest15(context) {
  const url = new URL(context.request.url);
  const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/music\/?/, "");
  return handleMusicWorkerRequest(context.request, rawPath, context.env);
}
var init_path7 = __esm({
  "functions/api/music/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_x8rrMusicWorker();
    __name(onRequest15, "onRequest");
  }
});

// src/utils/esrbRatingCore.ts
function decodeHtmlEntities(input) {
  return String(input || "").replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec))).replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/&rsquo;|&lsquo;/g, "'").replace(/&rdquo;|&ldquo;|&quot;/g, '"').replace(/&ndash;|&mdash;/g, "-").replace(/&amp;/g, "&").replace(/&trade;/g, "").replace(/&reg;/g, "").replace(/&nbsp;/g, " ").trim();
}
function normalizeEsrbTitle(title2) {
  return decodeHtmlEntities(title2).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[™®©]/g, "").replace(/['’`]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function normalizeRatingLookupKey(title2) {
  return normalizeEsrbTitle(cleanGameTitleForEsrbQuery(title2)).replace(/\s+/g, "");
}
function cleanGameTitleForEsrbQuery(title2) {
  return String(title2 || "").replace(
    /\s*[\(\[][^)\]]*(?:flash|html5|webgl|port|n64|gba|nds|nes|snes|psx|ps1|dos|arcade|unofficial|clone|infinite|unblocked|usa|europe|japan|world|rev\s*\d+)[^)\]]*[\)\]]\s*/gi,
    " "
  ).replace(/\s+(?:alpha|beta)?\s*v?\d+\.\d+\.\d+(?:\s*(?:beta|alpha))?$/gi, "").replace(/\s+(?:html5|webgl|flash|pico-8)$/gi, "").replace(/\s+/g, " ").trim();
}
function stripEditionWords(normalizedTitle) {
  return normalizedTitle.replace(
    /\b(version|edition|deluxe|complete|ultimate|definitive|enhanced|remastered|remake|hd|vr|3d|plus|dx|goty|game of the year|collection|trilogy|replanted|classic|anniversary|special|standard|digital|bundle|pack|core)\b/g,
    " "
  ).replace(/\s+/g, " ").trim();
}
function parseEsrbCodeFromBadge(badgePath, altLabel) {
  const pathMatch = badgePath.match(/\/(E10\+|E10plus|E|T|M|AO|RP)(?:\.(?:svg|png))?$/i);
  if (pathMatch) {
    const raw = pathMatch[1].toUpperCase();
    if (raw === "E10PLUS" || raw === "E10+") return "E10+";
    if (raw === "E" || raw === "T" || raw === "M" || raw === "AO" || raw === "RP") return raw;
  }
  const alt = (altLabel || "").toLowerCase().trim();
  if (alt === "everyone") return "E";
  if (alt === "everyone 10+") return "E10+";
  if (alt === "teen") return "T";
  if (alt === "mature 17+" || alt === "mature") return "M";
  if (alt === "adults only 18+" || alt === "adults only") return "AO";
  if (alt.startsWith("rating pending")) return "RP";
  return null;
}
function getEsrbLabelForCode(code) {
  switch (code) {
    case "E":
      return "Everyone";
    case "E10+":
      return "Everyone 10+";
    case "T":
      return "Teen";
    case "M":
      return "Mature 17+";
    case "AO":
      return "Adults Only 18+";
    case "RP":
      return "Rating Pending";
  }
}
function parseEsrbSearchHtml(html) {
  if (!html || typeof html !== "string") return [];
  const blocks = html.split('<div class="game">').slice(1);
  const results = [];
  for (const block of blocks) {
    const linkMatch = block.match(/<h2>\s*<a\s+href="([^"]+)">([\s\S]*?)<\/a>\s*<\/h2>/i);
    if (!linkMatch) continue;
    const esrbUrl = linkMatch[1].trim();
    const title2 = decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, ""));
    const tableImgMatch = block.match(/<td>\s*<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"/i);
    const headingImgMatch = block.match(/<div class="heading">[\s\S]*?<img[^>]+src="([^"]+)"/i);
    const rawBadgePath = (tableImgMatch?.[1] || headingImgMatch?.[1] || "").trim();
    const rawAlt = decodeHtmlEntities(tableImgMatch?.[2] || "");
    if (!rawBadgePath) continue;
    const badgePath = rawBadgePath.startsWith("https://www.esrb.org") ? rawBadgePath.slice("https://www.esrb.org".length) : rawBadgePath;
    const code = parseEsrbCodeFromBadge(badgePath, rawAlt);
    if (!code) continue;
    const platformsMatch = block.match(/<div class="platforms">([\s\S]*?)<\/div>/i);
    const platforms = platformsMatch ? decodeHtmlEntities(platformsMatch[1].replace(/<[^>]+>/g, "")) : "";
    const tds = [...block.matchAll(/<td>([\s\S]*?)<\/td>/gi)].map(
      (m) => decodeHtmlEntities(
        m[1].replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, " ").replace(/\s*,\s*,+/g, ",").replace(/\s+/g, " ").replace(/^,\s*|,\s*$/g, "").trim()
      )
    );
    const rawDescriptors = (tds[1] || "").trim();
    const descriptors = /^no\s+content\s+descriptors$/i.test(rawDescriptors) ? "" : rawDescriptors;
    const rawInteractive = (tds[2] || "").trim();
    const interactiveElements = /^no\s+interactive\s+elements$/i.test(rawInteractive) ? "" : rawInteractive;
    const synopsisMatch = block.match(/<div class="synopsis">([\s\S]*?)<\/div>/i);
    const synopsis = synopsisMatch ? decodeHtmlEntities(synopsisMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")) : "";
    results.push({
      title: title2,
      esrbUrl,
      platforms,
      code,
      label: rawAlt || getEsrbLabelForCode(code),
      badgePath,
      descriptors,
      interactiveElements,
      synopsis
    });
  }
  return results;
}
function pickBestEsrbMatch(gameName, candidates) {
  if (!candidates || candidates.length === 0) return null;
  const cleaned = cleanGameTitleForEsrbQuery(gameName);
  const qNorm = normalizeEsrbTitle(cleaned);
  const qCompact = qNorm.replace(/\s+/g, "");
  if (!qNorm || qCompact.length < 2) return null;
  const qBase = stripEditionWords(qNorm);
  const qBaseCompact = qBase.replace(/\s+/g, "");
  let best = null;
  let bestScore = 0;
  for (const cand of candidates) {
    const rawSegments = [cand.title, ...cand.title.split(/[\/+]/).map((s) => s.trim()).filter(Boolean)];
    for (let sIdx = 0; sIdx < rawSegments.length; sIdx++) {
      const seg = rawSegments[sIdx];
      const rNorm = normalizeEsrbTitle(seg);
      const rCompact = rNorm.replace(/\s+/g, "");
      const rBase = stripEditionWords(rNorm);
      const rBaseCompact = rBase.replace(/\s+/g, "");
      const isBundleSeg = sIdx > 0;
      let score = 0;
      if (rNorm === qNorm) {
        score = isBundleSeg ? 94 : 100;
      } else if (rCompact === qCompact) {
        score = isBundleSeg ? 91 : 96;
      } else if (qBase && rBase === qBase) {
        score = isBundleSeg ? 87 : 92;
      } else if (qBaseCompact.length >= 3 && rBaseCompact === qBaseCompact) {
        score = isBundleSeg ? 85 : 90;
      } else if (!isBundleSeg && qCompact.length >= 4 && rNorm.startsWith(qNorm + " ") && stripEditionWords(rNorm.slice(qNorm.length)).length === 0) {
        score = 88;
      }
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
  }
  return best;
}
function buildEsrbProxyImageUrl(badgePath) {
  const clean = badgePath.startsWith("/") ? badgePath : `/${badgePath}`;
  return `/api/esrb/image?src=${encodeURIComponent(clean)}`;
}
function buildGameRatingInfoFromEsrb(match) {
  const badgePath = match.badgePath || OFFICIAL_ESRB_IMAGE_PATHS[match.code];
  const officialBadgeUrl = `${ESRB_ORIGIN}${badgePath.startsWith("/") ? badgePath : `/${badgePath}`}`;
  const badgeUrl = buildEsrbProxyImageUrl(badgePath);
  const requiresGate = match.code === "M" || match.code === "AO";
  const gateMinAge = match.code === "AO" ? "18+" : match.code === "M" ? "17+" : void 0;
  const age = match.code === "AO" ? "18+" : match.code === "M" ? "17+" : match.code === "T" ? "13+" : match.code === "E10+" ? "10+" : void 0;
  const specialTags = match.descriptors ? match.descriptors.split(",").map((s) => s.trim()).filter(Boolean) : [];
  return {
    code: match.code,
    label: match.label || getEsrbLabelForCode(match.code),
    age,
    descriptors: match.descriptors || void 0,
    interactiveElements: match.interactiveElements || void 0,
    synopsis: match.synopsis || void 0,
    esrbTitle: match.title,
    esrbUrl: match.esrbUrl,
    badgePath,
    badgeUrl,
    officialBadgeUrl,
    requiresGate,
    gateMinAge,
    specialTags,
    warningMessage: match.synopsis || void 0,
    source: "esrb"
  };
}
function isValidEsrbBadgePath(pathOrUrl) {
  let clean = String(pathOrUrl || "").trim();
  if (!clean) return null;
  if (clean.startsWith(ESRB_ORIGIN)) {
    clean = clean.slice(ESRB_ORIGIN.length);
  }
  if (!clean.startsWith("/wp-content/")) return null;
  if (clean.includes("..") || clean.includes("\\")) return null;
  if (!/\.(svg|png|webp|jpg|jpeg)$/i.test(clean)) return null;
  return clean;
}
async function fetchEsrbRatingDetailed(gameName) {
  const query = cleanGameTitleForEsrbQuery(gameName);
  if (!query || normalizeEsrbTitle(query).replace(/\s+/g, "").length < 2) {
    return { status: "unrated", rating: null };
  }
  try {
    const url = `${ESRB_SEARCH_ENDPOINT}?searchKeyword=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(1e4)
    });
    if (!res.ok) {
      return { status: "unavailable", rating: null };
    }
    const data = await res.json();
    if (typeof data?.html_results !== "string") {
      return { status: "unavailable", rating: null };
    }
    const parsed = parseEsrbSearchHtml(data.html_results);
    const best = pickBestEsrbMatch(gameName, parsed);
    if (!best) {
      return { status: "unrated", rating: null };
    }
    return { status: "matched", rating: buildGameRatingInfoFromEsrb(best) };
  } catch {
    return { status: "unavailable", rating: null };
  }
}
var ESRB_ORIGIN, ESRB_SEARCH_ENDPOINT, OFFICIAL_ESRB_IMAGE_PATHS;
var init_esrbRatingCore = __esm({
  "src/utils/esrbRatingCore.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    ESRB_ORIGIN = "https://www.esrb.org";
    ESRB_SEARCH_ENDPOINT = "https://www.esrb.org/wp-json/esrb/v1/search";
    OFFICIAL_ESRB_IMAGE_PATHS = {
      E: "/wp-content/themes/esrb/assets/images/E.svg",
      "E10+": "/wp-content/themes/esrb/assets/images/E10+.svg",
      T: "/wp-content/themes/esrb/assets/images/T.svg",
      M: "/wp-content/themes/esrb/assets/images/M.svg",
      AO: "/wp-content/themes/esrb/assets/images/AO.svg",
      RP: "/wp-content/themes/esrb/assets/images/RP.svg"
    };
    __name(decodeHtmlEntities, "decodeHtmlEntities");
    __name(normalizeEsrbTitle, "normalizeEsrbTitle");
    __name(normalizeRatingLookupKey, "normalizeRatingLookupKey");
    __name(cleanGameTitleForEsrbQuery, "cleanGameTitleForEsrbQuery");
    __name(stripEditionWords, "stripEditionWords");
    __name(parseEsrbCodeFromBadge, "parseEsrbCodeFromBadge");
    __name(getEsrbLabelForCode, "getEsrbLabelForCode");
    __name(parseEsrbSearchHtml, "parseEsrbSearchHtml");
    __name(pickBestEsrbMatch, "pickBestEsrbMatch");
    __name(buildEsrbProxyImageUrl, "buildEsrbProxyImageUrl");
    __name(buildGameRatingInfoFromEsrb, "buildGameRatingInfoFromEsrb");
    __name(isValidEsrbBadgePath, "isValidEsrbBadgePath");
    __name(fetchEsrbRatingDetailed, "fetchEsrbRatingDetailed");
  }
});

// functions/api/esrb/image.ts
var image_exports = {};
__export(image_exports, {
  onRequest: () => onRequest16
});
async function onRequest16(context) {
  const url = new URL(context.request.url);
  const srcParam = (url.searchParams.get("src") || "").trim();
  const codeParam = (url.searchParams.get("code") || "").trim().toUpperCase();
  let badgePath = isValidEsrbBadgePath(srcParam);
  if (!badgePath && codeParam && OFFICIAL_ESRB_IMAGE_PATHS[codeParam]) {
    badgePath = OFFICIAL_ESRB_IMAGE_PATHS[codeParam];
  }
  if (!badgePath) {
    return new Response("Invalid ESRB image path", { status: 400 });
  }
  const encodedPath = badgePath.replace(/\+/g, "%2B");
  const upstreamUrl = `${ESRB_ORIGIN}${encodedPath}`;
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        "User-Agent": USER_AGENT6,
        Accept: "image/svg+xml,image/png,image/webp,image/*,*/*;q=0.8",
        Referer: `${ESRB_ORIGIN}/`
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8e3)
    });
    if (!upstream.ok) {
      return new Response("ESRB badge not found upstream", { status: 404 });
    }
    const contentType = upstream.headers.get("content-type") || (badgePath.endsWith(".svg") ? "image/svg+xml; charset=utf-8" : "image/png");
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=604800"
      }
    });
  } catch {
    return new Response("Failed to fetch ESRB badge", { status: 502 });
  }
}
var USER_AGENT6;
var init_image = __esm({
  "functions/api/esrb/image.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_esrbRatingCore();
    USER_AGENT6 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    __name(onRequest16, "onRequest");
  }
});

// functions/api/esrb/ratings.ts
var ratings_exports = {};
__export(ratings_exports, {
  onRequest: () => onRequest17
});
async function loadSnapshot(context) {
  if (!snapshotCachePromise) {
    const assetUrl = new URL("/esrb-cache.json", context.request.url);
    const fetcher = context.env?.ASSETS ? context.env.ASSETS.fetch(new Request(assetUrl.toString())) : fetch(assetUrl.toString());
    snapshotCachePromise = fetcher.then(async (res) => {
      if (!res.ok) {
        return { ratings: {}, unrated: /* @__PURE__ */ new Set() };
      }
      const data = await res.json();
      return {
        ratings: data.ratings || {},
        unrated: new Set(data.unrated || [])
      };
    }).catch(() => {
      snapshotCachePromise = null;
      return { ratings: {}, unrated: /* @__PURE__ */ new Set() };
    });
  }
  return snapshotCachePromise;
}
async function resolveTitle(title2, snapshot) {
  const key = normalizeRatingLookupKey(title2);
  if (!key || key.length < 2) {
    return { key, rating: null, status: "unrated" };
  }
  if (key in snapshot.ratings) {
    return { key, rating: snapshot.ratings[key], status: "matched" };
  }
  if (snapshot.unrated.has(key)) {
    return { key, rating: null, status: "unrated" };
  }
  if (liveMemoryCache.has(key)) {
    const cached = liveMemoryCache.get(key) || null;
    return { key, rating: cached, status: cached ? "matched" : "unrated" };
  }
  const retryAt = unavailableRetryUntil.get(key);
  if (retryAt && Date.now() < retryAt) {
    return { key, rating: null, status: "unavailable" };
  }
  const fetched = await fetchEsrbRatingDetailed(title2);
  if (fetched.status === "unavailable") {
    unavailableRetryUntil.set(key, Date.now() + 6e4);
    return { key, rating: null, status: "unavailable" };
  }
  unavailableRetryUntil.delete(key);
  liveMemoryCache.set(key, fetched.rating);
  return { key, rating: fetched.rating, status: fetched.status };
}
async function onRequest17(context) {
  const snapshot = await loadSnapshot(context);
  const url = new URL(context.request.url);
  if (context.request.method === "GET") {
    const title2 = (url.searchParams.get("title") || "").trim();
    if (!title2) {
      return Response.json({ error: "Missing title query param" }, { status: 400 });
    }
    const { key, rating, status } = await resolveTitle(title2, snapshot);
    return Response.json(
      { key, rating, unavailable: status === "unavailable", source: "esrb" },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": status === "unavailable" ? "no-store" : "public, max-age=3600"
        }
      }
    );
  }
  if (context.request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  let titles = [];
  try {
    const body = await context.request.json();
    if (Array.isArray(body?.titles)) {
      titles = body.titles.filter((t) => typeof t === "string" && t.trim().length > 0).slice(0, 20);
    }
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const ratings = {};
  const unavailable = [];
  const CONCURRENCY = 2;
  let cursor = 0;
  async function worker() {
    while (cursor < titles.length) {
      const idx = cursor++;
      const title2 = titles[idx];
      const { key, rating, status } = await resolveTitle(title2, snapshot);
      if (key) {
        if (status === "unavailable") {
          unavailable.push(key);
        } else {
          ratings[key] = rating;
        }
      }
    }
  }
  __name(worker, "worker");
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, titles.length) }, () => worker()));
  return Response.json(
    { ratings, unavailable, source: "esrb" },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": unavailable.length > 0 ? "no-store" : "public, max-age=3600"
      }
    }
  );
}
var snapshotCachePromise, liveMemoryCache, unavailableRetryUntil;
var init_ratings = __esm({
  "functions/api/esrb/ratings.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_esrbRatingCore();
    snapshotCachePromise = null;
    liveMemoryCache = /* @__PURE__ */ new Map();
    unavailableRetryUntil = /* @__PURE__ */ new Map();
    __name(loadSnapshot, "loadSnapshot");
    __name(resolveTitle, "resolveTitle");
    __name(onRequest17, "onRequest");
  }
});

// functions/api/webrtc/ice-servers.ts
var ice_servers_exports = {};
__export(ice_servers_exports, {
  DEFAULT_ICE_SERVERS: () => DEFAULT_ICE_SERVERS,
  onRequest: () => onRequest18,
  resolveDynamicIceServers: () => resolveDynamicIceServers
});
async function resolveDynamicIceServers(env2 = {}) {
  const servers = [];
  const cfTokenId = env2.CLOUDFLARE_TURN_TOKEN_ID?.trim();
  const cfApiToken = env2.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (cfTokenId && cfApiToken) {
    try {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ ttl: 43200 }),
          signal: AbortSignal.timeout(3500)
        }
      );
      if (res.ok) {
        const data = await res.json();
        const cfList = Array.isArray(data?.iceServers) ? data.iceServers : data?.iceServers ? [data.iceServers] : [];
        for (const entry of cfList) {
          if (entry?.urls) servers.push(entry);
        }
      }
    } catch {
    }
  }
  const meteredDomain = env2.METERED_TURN_DOMAIN?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const meteredApiKey = env2.METERED_TURN_API_KEY?.trim();
  if (meteredDomain && meteredApiKey) {
    try {
      const res = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          for (const entry of list) {
            if (entry?.urls) servers.push(entry);
          }
        }
      }
    } catch {
    }
  }
  const customUrls = String(env2.TURN_URLS || env2.VITE_TURN_URLS || "").split(",").map((u) => u.trim()).filter(Boolean);
  if (customUrls.length > 0) {
    servers.push({
      urls: customUrls,
      username: env2.TURN_USERNAME || env2.VITE_TURN_USERNAME || "",
      credential: env2.TURN_CREDENTIAL || env2.VITE_TURN_CREDENTIAL || ""
    });
  }
  return [...servers, ...DEFAULT_ICE_SERVERS];
}
async function onRequest18(context) {
  if (context.request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }
  const iceServers = await resolveDynamicIceServers(context.env || {});
  return new Response(
    JSON.stringify({
      iceServers,
      ttl: 600
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store"
      }
    }
  );
}
var DEFAULT_ICE_SERVERS;
var init_ice_servers = __esm({
  "functions/api/webrtc/ice-servers.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    DEFAULT_ICE_SERVERS = [
      {
        urls: [
          "stun:stun.cloudflare.com:3478",
          "stun:stun.l.google.com:19302",
          "stun:stun1.l.google.com:19302",
          "stun:stun2.l.google.com:19302",
          "stun:stun3.l.google.com:19302",
          "stun:stun.relay.metered.ca:80"
        ]
      },
      {
        urls: [
          "turn:global.relay.metered.ca:80",
          "turn:global.relay.metered.ca:80?transport=tcp",
          "turn:global.relay.metered.ca:443",
          "turn:global.relay.metered.ca:443?transport=tcp",
          "turns:global.relay.metered.ca:443?transport=tcp",
          "turn:standard.relay.metered.ca:80",
          "turn:standard.relay.metered.ca:80?transport=tcp",
          "turn:standard.relay.metered.ca:443",
          "turn:standard.relay.metered.ca:443?transport=tcp",
          "turns:standard.relay.metered.ca:443?transport=tcp",
          "turn:a.relay.metered.ca:80?transport=tcp",
          "turn:a.relay.metered.ca:443?transport=tcp"
        ],
        username: "openrelayproject",
        credential: "openrelayproject"
      }
    ];
    __name(resolveDynamicIceServers, "resolveDynamicIceServers");
    __name(onRequest18, "onRequest");
  }
});

// src/utils/epgRatingHelpers.ts
function normalizeTitleKey(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}
function stripCircledSymbols(name) {
  return name.replace(/[\u24B6-\u24E9]/g, "").trim();
}
function normalizeRatingBadge(raw) {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!clean || clean === "NA" || clean === "N/A" || clean === "NONE" || clean === "UNRATED" || clean === "UNKNOWN" || clean === "NR" || clean === "-") {
    return void 0;
  }
  const table = {
    TVY: "TV-Y",
    "TV-Y": "TV-Y",
    Y: "TV-Y",
    C: "TV-Y",
    P: "TV-Y",
    TVY7: "TV-Y7",
    "TV-Y7": "TV-Y7",
    TVY7FV: "TV-Y7",
    "TV-Y7-FV": "TV-Y7",
    Y7: "TV-Y7",
    C8: "TV-Y7",
    "7": "TV-Y7",
    "7+": "TV-Y7",
    "8": "TV-Y7",
    FSK6: "TV-Y7",
    "6": "TV-Y7",
    "6+": "TV-Y7",
    TVG: "TV-G",
    "TV-G": "TV-G",
    G: "G",
    U: "TV-G",
    AL: "TV-G",
    ALL: "TV-G",
    TP: "TV-G",
    T: "TV-G",
    L: "TV-G",
    KT: "TV-G",
    FSK0: "TV-G",
    "0": "TV-G",
    "3": "TV-G",
    "4": "TV-G",
    "5": "TV-G",
    TVPG: "TV-PG",
    "TV-PG": "TV-PG",
    PG: "PG",
    PG8: "TV-PG",
    M: "TV-PG",
    "9": "TV-PG",
    "10": "TV-PG",
    "10+": "TV-PG",
    "11": "TV-PG",
    "12": "TV-PG",
    "12+": "TV-PG",
    "12A": "PG-13",
    FSK12: "TV-PG",
    PG13: "PG-13",
    "PG-13": "PG-13",
    "13": "PG-13",
    "13+": "PG-13",
    TV14: "TV-14",
    "TV-14": "TV-14",
    "14": "TV-14",
    "14+": "TV-14",
    "14A": "TV-14",
    VM14: "TV-14",
    "15": "TV-14",
    "15+": "TV-14",
    "16": "TV-14",
    "16+": "TV-14",
    FSK16: "TV-14",
    MA15: "TV-14",
    "MA15+": "TV-14",
    "AV15+": "TV-14",
    TVMA: "TV-MA",
    "TV-MA": "TV-MA",
    R: "R",
    NC17: "NC-17",
    "NC-17": "NC-17",
    "18": "TV-MA",
    "18+": "TV-MA",
    "18A": "TV-MA",
    "R18+": "TV-MA",
    M18: "TV-MA",
    R21: "TV-MA",
    VM18: "TV-MA",
    FSK18: "TV-MA"
  };
  return table[clean] || (/^(TV-Y|TV-Y7|TV-G|TV-PG|TV-14|TV-MA|G|PG|PG-13|R|NC-17)$/.test(clean) ? clean : void 0);
}
function getCuratedTitleRating(title2) {
  if (!title2) return void 0;
  for (const rule of CURATED_RULES) {
    if (rule.pattern.test(title2)) {
      return rule.rating;
    }
  }
  return void 0;
}
function getChannelAwareFallbackRating(channelInfo, title2, progCategory) {
  const chId = (channelInfo.id || "").toLowerCase();
  const chName = (channelInfo.name || "").toLowerCase();
  const chCat = (channelInfo.category || "").toLowerCase();
  const subType = (channelInfo.subType || "").toLowerCase();
  const pCat = (progCategory || "").toLowerCase();
  const t = (title2 || "").toLowerCase();
  if (chId === "south-park-247" || chName.includes("south park") || chId === "adult-swim" && /robot chicken|aqua teen|superjail|metalocalypse|boondocks|smiling friends/.test(t)) {
    return "TV-MA";
  }
  if (chId === "adult-swim" || chName.includes("adult swim")) return "TV-14";
  if (chId === "pbs-kids" || chId === "baby-shark-tv" || chId === "babyfirst" || chId === "abckids-au-r2v" || subType.includes("preschool") || /\b(baby|toddler|nick jr|cbeebies|peppa|dora|teletubbies|moonbug|little stars|pbs kids|forever kids|abc kids|tg junior|toys and colors)\b/i.test(chName)) {
    return "TV-Y";
  }
  if (chCat.includes("kids") || chCat.includes("family") || subType.includes("cartoon") || /\b(cartoon network|nickelodeon|nicktoons|boomerang|cbbc|abc me|boing|teen|pop|kidoodle|toon)\b/i.test(chName)) {
    return "TV-Y7";
  }
  if (chCat === "news" || chCat === "music" || chCat === "ambiance" || chCat === "shopping" || chCat === "educational" || pCat.includes("news") || pCat.includes("weather") || pCat.includes("cooking") || pCat.includes("food") || pCat.includes("travel") || pCat.includes("home") || pCat.includes("music") || /\b(news|radio|fm|bbc world|france 24|dw |cgtn|al jazeera|nhk|bloomberg|reuters|cnbc|msnbc|cnn|fox news|sky news|newstalk|qvc|hsn|gemstv|tvsn|fireplace|naturescape|stingray|vevo|xite|food|cooking|kitchen|this old house|weather|oireachtas|parliament|cpac|educational)\b/i.test(chName + " " + t)) {
    return "TV-G";
  }
  if (/\b(terror|horror|slasher|grindhouse|uncensored|gore|twisted)\b/i.test(chName + " " + pCat + " " + t) || chId.includes("terror") || chId.includes("asylum")) {
    return "TV-MA";
  }
  if (chCat === "crime" || chCat === "sci-fi & horror" || pCat.includes("crime") || pCat.includes("horror") || pCat.includes("mystery") || pCat.includes("thriller") || /\b(crime|murder|forensic|detective|cold case|patrol|cops|jail|cheaters|bounty|ufc|mma|boxing|fight|bellator|wrestling|horror|sci-fi|thriller|action|dark|court)\b/i.test(chName + " " + pCat)) {
    return "TV-14";
  }
  if (chCat === "anime" || pCat.includes("anime")) {
    return /\b(naruto|sailor moon|pok[eé]mon|yu-gi-oh|digimon)\b/i.test(t) ? "TV-PG" : "TV-14";
  }
  if (chCat === "sports" || pCat.includes("sport")) {
    return /\b(boxing|ufc|mma|fight|wrestling|wwe|tna|aew|poker|bull)\b/i.test(chName + " " + t) ? "TV-PG" : "TV-G";
  }
  if (chCat === "game show" || pCat.includes("game show")) {
    return /\b(feud|deal|chase|jeopardy|wheel|price|buzzr|game show)\b/i.test(chName + " " + t) ? "TV-G" : "TV-PG";
  }
  if (chCat === "lifestyle" || chCat === "documentary" || chCat === "documentaries (en)" || chCat === "gaming & tech") {
    if (/\b(war|crime|murder|combat|forensic)\b/i.test(chName + " " + t)) return "TV-14";
    if (/\b(pbs|ket|educational|history & science)\b/i.test(chName + " " + t)) return "TV-G";
    return /\b(survival|disaster|history|science|space|nature|animal|diy|home|garden|food)\b/i.test(chName + " " + t) ? "TV-PG" : "TV-G";
  }
  if (chCat === "movies" || chCat === "vod movies (en)" || pCat.includes("movie") || pCat.includes("film")) {
    return /\b(action|thriller|crime|fight|warrior|blood|kill|dead|nightmare|terror)\b/i.test(t) ? "R" : "PG-13";
  }
  return "TV-PG";
}
function resolveAccurateProgrammeRating(programme, channelInfo, tmdbRatings) {
  const chName = (channelInfo.name || "").toLowerCase();
  const chId = (channelInfo.id || "").toLowerCase();
  const chCat = (channelInfo.category || "").toLowerCase();
  const isPreschoolChannel = chId === "pbs-kids" || chId === "baby-shark-tv" || chId === "babyfirst" || chId === "abckids-au-r2v" || /\b(baby|toddler|nick jr|cbeebies|pbs kids|abc kids|tg junior|toys and colors)\b/i.test(chName);
  const isKidsChannel = isPreschoolChannel || (chCat.includes("kids") || /\b(cartoon network|nickelodeon|nicktoons|boomerang|cbbc|abc me|boing)\b/i.test(chName)) && !chName.includes("animation+") && !chId.includes("adult-swim");
  const curated = getCuratedTitleRating(programme.title);
  if (curated) return curated;
  const key = normalizeTitleKey(programme.title);
  const tmdbVal = key && tmdbRatings ? tmdbRatings instanceof Map ? tmdbRatings.get(key) : tmdbRatings[key] : void 0;
  const normTmdb = tmdbVal ? normalizeRatingBadge(tmdbVal) : void 0;
  const existing = programme.rating ? normalizeRatingBadge(programme.rating) : void 0;
  if (existing) {
    if (isPreschoolChannel && ["TV-14", "TV-MA", "R", "NC-17", "PG-13"].includes(existing)) {
      return normTmdb && ["TV-Y", "TV-Y7", "TV-G", "G", "PG"].includes(normTmdb) ? normTmdb : "TV-Y";
    }
    if (isKidsChannel && ["TV-MA", "R", "NC-17"].includes(existing)) {
      return normTmdb && ["TV-Y", "TV-Y7", "TV-G", "G", "PG", "TV-PG"].includes(normTmdb) ? normTmdb : "TV-Y7";
    }
    if (!isKidsChannel && (existing === "TV-Y" || existing === "TV-Y7")) {
      return normTmdb || getChannelAwareFallbackRating(channelInfo, programme.title, programme.category);
    }
    if (existing === "TV-PG" && normTmdb) {
      return normTmdb;
    }
    return existing;
  }
  if (normTmdb) return normTmdb;
  return getChannelAwareFallbackRating(channelInfo, programme.title, programme.category);
}
function buildChannelFallbackSchedule(ch, nowMs = Date.now()) {
  const hourStart = Math.floor(nowMs / 36e5) * 36e5;
  const cleanName = stripCircledSymbols(ch.name);
  const cat = (ch.category || "").trim();
  const subType = (ch.subType || "").trim();
  const isRadio = /\b(fm|radio|newstalk|spin 103|classic hits|106\.8|98fm|q102|fm104)\b/i.test(cleanName);
  const isNews = cat === "News" || /\b(news|oireachtas|parliament|al jazeera|cgtn|france 24|dw |antena 3)\b/i.test(cleanName);
  if (ch.id === "pbs-kids") {
    const slot = Math.floor(nowMs / 18e5);
    const out2 = [];
    const baseStart = slot * 18e5;
    for (let i = 0; i < 6; i++) {
      const show = PBS_KIDS_SHOWS[(slot + i) % PBS_KIDS_SHOWS.length];
      out2.push({
        title: show.title,
        start: baseStart + i * 18e5,
        stop: baseStart + (i + 1) * 18e5,
        desc: show.desc,
        category: "Kids",
        rating: show.rating
      });
    }
    return out2;
  }
  let titles;
  if (isRadio) {
    titles = [`${cleanName} \u2014 Live Radio`, `${cleanName} \u2014 Continuous Music & Talk`, `${cleanName} \u2014 Evening Mix`];
  } else if (isNews) {
    titles = [`${cleanName} \u2014 Live News Coverage`, `${cleanName} \u2014 World Report & Analysis`, `${cleanName} \u2014 Breaking Headlines`];
  } else if (cat === "Kids" || subType.includes("Kids") || subType.includes("Preschool")) {
    titles = [`${cleanName} \u2014 Kids Programming`, `${cleanName} \u2014 Animated Favorites`, `${cleanName} \u2014 Family Time`];
  } else if (cat === "Sports") {
    titles = [`${cleanName} \u2014 Live Sports & Highlights`, `${cleanName} \u2014 Action Replay`, `${cleanName} \u2014 Championship Showcase`];
  } else if (cat === "Documentary" || cat === "Documentaries (EN)" || cat === "Educational") {
    titles = [`${cleanName} \u2014 Documentary Feature`, `${cleanName} \u2014 Exploring History & Science`, `${cleanName} \u2014 Special Presentation`];
  } else if (cat === "Gaming & Tech") {
    titles = [`${cleanName} \u2014 Featured Episodes`, `${cleanName} \u2014 Creator Marathon`, `${cleanName} \u2014 Highlights & Challenges`];
  } else if (cat === "Music") {
    titles = [`${cleanName} \u2014 Non-Stop Music Videos`, `${cleanName} \u2014 Top Hits & Classics`, `${cleanName} \u2014 Live Sessions`];
  } else if (cat === "Movies" || cat === "VOD Movies (EN)") {
    titles = [`${cleanName} \u2014 Feature Presentation`, `${cleanName} \u2014 Movie Marathon`, `${cleanName} \u2014 Double Feature`];
  } else {
    titles = [`${cleanName} \u2014 Featured Broadcast`, `${cleanName} \u2014 Continuing Programming`, `${cleanName} \u2014 Next Showcase`];
  }
  const out = [];
  for (let i = 0; i < 4; i++) {
    const title2 = titles[i % titles.length];
    const start = hourStart + i * 36e5;
    const stop = start + 36e5;
    const rating = getChannelAwareFallbackRating({ id: ch.id, name: cleanName, category: cat, subType }, title2);
    out.push({
      title: title2,
      start,
      stop,
      desc: ch.description || `Broadcast programming on ${cleanName}.`,
      category: cat || "Entertainment",
      rating
    });
  }
  return out;
}
var CURATED_RULES, PBS_KIDS_SHOWS;
var init_epgRatingHelpers = __esm({
  "src/utils/epgRatingHelpers.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(normalizeTitleKey, "normalizeTitleKey");
    __name(stripCircledSymbols, "stripCircledSymbols");
    __name(normalizeRatingBadge, "normalizeRatingBadge");
    CURATED_RULES = [
      // Preschool (TV-Y)
      {
        pattern: /\b(peppa pig|barney|daniel tiger|curious george|dora the explorer|dora|blue'?s clues|bubble guppies|paw patrol|teletubbies|blippi|caillou|cocomelon|baby shark|masha and the bear|pocoyo|sesame street|super simple|elmo|elena wonders|elinor wonders why|donkey hodie|molly of denali|alma'?s way|work it out wombats|lyla in the loop|pinkalicious|thomas & friends|bob the builder|strawberry shortcake|maya the bee|wiggles|star wars:? young jedi adventures|young jedi adventures|princess play time|phoebe & jay|timmy time|hogie the globehopper|counting with paula|berry and dolly)\b/i,
        rating: "TV-Y"
      },
      // Kids Action / Cartoons (TV-Y7)
      {
        pattern: /\b(spongebob|avatar:? the last airbender|legend of korra|teenage mutant ninja turtles|tmnt|teen titans|ben 10|adventure time|regular show|amazing world of gumball|gumball|craig of the creek|power rangers|pok[eé]mon|yu-gi-oh|beyblade|transformers|sonic|mario|johnny test|grizzy|rabbids|smurfs|looney tunes|scooby-doo|scooby doo|inspector gadget|pink panther|arthur|wild kratts|xavier riddle|loud house|fairly oddparents|danny phantom|rugrats|hey arnold|animaniacs|garfield)\b/i,
        rating: "TV-Y7"
      },
      // Family / General Audiences (TV-G)
      {
        pattern: /\b(price is right|wheel of fortune|jeopardy|let'?s make a deal|this old house|antiques roadshow|addams family|mr\.? bean|bob ross|joy of painting|iron chef|good eats|pioneer woman|essence of emeril|cook'?s country|america'?s test kitchen|lidia'?s kitchen|homes under the hammer|escape to the country|property brothers|tiny house|say yes to the dress|how it'?s made|planetary|nasa|cosmos|opry live|grand ole opry|bloomberg originals|take charge)\b/i,
        rating: "TV-G"
      },
      // Teen / Classic Sitcoms / Reality / Game Shows / Softer Crime (TV-PG)
      {
        pattern: /\b(everybody hates chris|seinfeld|frasier|cheers|friends|roseanne|the jeffersons|three'?s company|all in the family|golden girls|home improvement|degrassi|touched by an angel|dr\.? quinn|highway to heaven|heartland|midsomer murders|columbo|murder, she wrote|matlock|perry mason|monk|psych|doc martin|doctor who|top gear|mst3k|mystery science theater|rifftrax|family feud|deal or no deal|wipeout|storage wars|pawn stars|american pickers|duck dynasty|four in a bed|come dine with me|baywatch|walker, texas ranger|hercules|xena|stargate|star trek|farscape|quantum leap|sliders|dateline|48 hours|unsolved mysteries|american greed|wwe|nxt|tna|impact wrestling|aew|how the universe works|modern marvels|mega structures)\b/i,
        rating: "TV-PG"
      },
      // TV-14 Shows / Crime / Reality / Anime / Action
      {
        pattern: /\b(rick and morty|family guy|american dad|futurama|bob'?s burgers|king of the hill|archer|hell'?s kitchen|kitchen nightmares|masterchef|hotel hell|bar rescue|forensic files|cold case files|the new detectives|first 48|snapped|on patrol:? live|live pd|cops|jail|cheaters|maury|steve wilkos|jerry springer|dog the bounty hunter|1000 ways to die|flavor of love|love & hip hop|love and hip hop|black ink crew|the challenge|wild '?n out|mtv cribs|catfish|teen mom|bad girls club|naruto|one piece|bleach|dragon ball|attack on titan|hunter x hunter|my hero academia|demon slayer|jujutsu kaisen|death note|cowboy bebop|inuyasha|ufc|bellator|pfl|boxing|championship boxing|fbi:? international|law & order|csi|ncis|criminal minds|bones|house|buffy|angel|supernatural|charmed|x-files|x files|twilight zone|outer limits|40 days and nights|last eyewitness)\b/i,
        rating: "TV-14"
      },
      // TV-MA Series
      {
        pattern: /\b(south park|robot chicken|metalocalypse|aqua teen|superjail|the boondocks|boondocks|moral orel|mr\.? pickles|smiling friends|breaking bad|better call saul|game of thrones|house of the dragon|succession|the sopranos|sopranos|the wire|the boys|peacemaker|fargo|dexter|true detective|walking dead|fear the walking dead|american horror story|yellowjackets|euphoria|ozark|narcos|sons of anarchy|mayans m\.c\.|spartacus|shameless|californication|entourage|deadwood|boardwalk empire|weeds)\b/i,
        rating: "TV-MA"
      },
      // Notable Movies (MPAA)
      {
        pattern: /\b(braveheart|pulp fiction|fight club|terminator|the matrix|matrix|die hard|deadpool|goodfellas|scarface|godfather|saving private ryan|gladiator|john wick|mad max|supercop|enemy of the state|the postcard killings|lords of salem|the street fighter|friday the 13th|nightmare on elm street|halloween|saw\b|scream\b|texas chainsaw|child'?s play|evil dead|alien\b|aliens\b|predator|robocop|total recall|blade runner|reservoir dogs|kill bill|django unchained|inglourious basterds|no country for old men|there will be blood|se7en|seven\b|silence of the lambs|the shining|exorcist)\b/i,
        rating: "R"
      },
      {
        pattern: /\b(grease|the dark knight|inception|interstellar|avengers|iron man|spider-man|batman|superman|jurassic park|indiana jones|star wars|pirates of the caribbean|lord of the rings|hobbit|harry potter|hunger games|twilight|back to the future|ghostbusters|men in black|top gun|mission:? impossible|james bond|goldeneye|casino royale|skyfall|transformers|fast & furious|fast and furious|the sixth sense|signs)\b/i,
        rating: "PG-13"
      },
      {
        pattern: /\b(mac and me|shrek|toy story|finding nemo|monsters, inc|incredibles|frozen|moana|encanto|coco|ratatouille|up\b|wall-e|kung fu panda|how to train your dragon|despicable me|minions|home alone|elf\b|mrs\.? doubtfire|jumanji|princess bride|hook\b|matilda|paddington|bee movie|ice age|madagascar|the goonies|e\.t\.|wizard of oz)\b/i,
        rating: "PG"
      }
    ];
    __name(getCuratedTitleRating, "getCuratedTitleRating");
    __name(getChannelAwareFallbackRating, "getChannelAwareFallbackRating");
    __name(resolveAccurateProgrammeRating, "resolveAccurateProgrammeRating");
    PBS_KIDS_SHOWS = [
      { title: "Daniel Tiger's Neighborhood", desc: "Explore life's little lessons with Daniel Tiger and friends.", rating: "TV-Y" },
      { title: "Curious George", desc: "Join everyone's favorite curious monkey on educational adventures.", rating: "TV-Y" },
      { title: "Wild Kratts", desc: "Chris and Martin Kratt dive into creature habitats around the world.", rating: "TV-Y7" },
      { title: "Alma's Way", desc: "Alma Rivera speaks up, listens to others, and solves problems in the Bronx.", rating: "TV-Y" },
      { title: "Lyla in the Loop", desc: "Lyla, her blue sidekick Stu, and her family tackle creative problem-solving.", rating: "TV-Y" },
      { title: "Work It Out Wombats!", desc: "Malik, Zadie, and Hamilton practice computational thinking in the Treeborhood.", rating: "TV-Y" },
      { title: "Pinkalicious & Peterrific", desc: "Inspiring kids to engage in the arts and self-expression.", rating: "TV-Y" },
      { title: "Elinor Wonders Why", desc: "Elinor and her pals explore nature, curiosity, and asking why.", rating: "TV-Y" },
      { title: "Donkey Hodie", desc: "Empowering preschoolers to be resourceful and resilient problem solvers.", rating: "TV-Y" },
      { title: "Xavier Riddle and the Secret Museum", desc: "Xavier and friends travel back in time to meet historical heroes.", rating: "TV-Y7" },
      { title: "Molly of Denali", desc: "Molly shares her life in rural Alaska with humor and resourcefulness.", rating: "TV-Y" },
      { title: "Arthur", desc: "Classic animated adventures with Arthur Read and friends in Elwood City.", rating: "TV-Y" }
    ];
    __name(buildChannelFallbackSchedule, "buildChannelFallbackSchedule");
  }
});

// functions/api/epg/now-next.ts
var now_next_exports = {};
__export(now_next_exports, {
  onRequest: () => onRequest19
});
async function loadSnapshot2(context) {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    const assetUrl = new URL("/epg-cache.json", context.request.url);
    const fetcher = context.env?.ASSETS ? context.env.ASSETS.fetch(new Request(assetUrl.toString())) : fetch(assetUrl.toString());
    const res = await fetcher;
    if (!res.ok) return {};
    const parsed = await res.json();
    cachedSnapshot = parsed;
    return parsed;
  } catch {
    return {};
  }
}
async function fetchAdultSwimLive() {
  try {
    const res = await fetch(ADULT_SWIM_SCHEDULE_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return [];
    const json = await res.json();
    const out = [];
    for (const item of Array.isArray(json?.data) ? json.data : []) {
      const start = typeof item.time === "number" ? Math.round(item.time) : Date.parse(item.startTime || "");
      const durationSec = Number(item.duration) || 0;
      if (!Number.isFinite(start) || durationSec <= 0) continue;
      const series = typeof item.seriesName === "string" ? item.seriesName.trim() : "";
      const episode = typeof item.name === "string" ? item.name.trim() : "";
      const title2 = series && episode ? `${series}: ${episode}` : episode || series;
      if (!title2) continue;
      const desc = item.season && item.episodeNumber ? `Season ${item.season}, Episode ${item.episodeNumber}` : void 0;
      out.push({
        title: title2,
        start,
        stop: Math.round(start + durationSec * 1e3),
        rating: "TV-14",
        ...desc ? { desc } : {}
      });
    }
    return out;
  } catch {
    return [];
  }
}
async function fetchPlutoLive() {
  const plutoById = {};
  try {
    const now = Date.now();
    const startIso = new Date(now - 2 * 36e5).toISOString();
    const stopIso = new Date(now + 6 * 36e5).toISOString();
    const url = `https://api.pluto.tv/v2/channels?start=${encodeURIComponent(startIso)}&stop=${encodeURIComponent(stopIso)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(3e3)
    });
    if (!res.ok) return plutoById;
    const list = await res.json();
    if (!Array.isArray(list)) return plutoById;
    for (const ch of list) {
      const chId = String(ch?._id || "").trim();
      if (!chId) continue;
      const timelines = Array.isArray(ch?.timelines) ? ch.timelines : [];
      const progs = [];
      for (const item of timelines) {
        const start = Date.parse(item?.start || "");
        const stop = Date.parse(item?.stop || "");
        const title2 = String(item?.title || "").trim();
        if (!Number.isFinite(start) || !Number.isFinite(stop) || stop <= start || !title2) continue;
        const ep = item?.episode || {};
        const rawRating = ep?.rating || item?.rating || "";
        const rating = typeof rawRating === "string" ? normalizeRatingBadge(rawRating) : void 0;
        const desc = typeof ep?.description === "string" ? ep.description.trim().slice(0, 180) : void 0;
        const category = typeof ep?.genre === "string" ? ep.genre.trim() : void 0;
        progs.push({
          title: title2,
          start,
          stop,
          ...desc ? { desc } : {},
          ...rating ? { rating } : {},
          ...category ? { category } : {}
        });
      }
      if (progs.length) {
        progs.sort((a, b) => a.start - b.start);
        plutoById[chId] = progs;
      }
    }
  } catch {
  }
  return plutoById;
}
async function getLiveEdgeFeeds() {
  const now = Date.now();
  if (liveEdgeCache && now - liveEdgeCache.fetchedAt < EDGE_LIVE_TTL_MS) {
    return liveEdgeCache;
  }
  const [adultSwim, plutoById] = await Promise.all([fetchAdultSwimLive(), fetchPlutoLive()]);
  const next = {
    fetchedAt: Date.now(),
    adultSwim,
    plutoById
  };
  if (adultSwim.length > 0 || Object.keys(plutoById).length > 0) {
    liveEdgeCache = next;
  }
  return next;
}
function projectExpiredScheduleForward(list, nowMs) {
  if (!list.length) return [];
  const firstStart = list[0].start;
  const lastStop = list[list.length - 1].stop;
  const span = Math.max(36e5, lastStop - firstStart);
  const cycles = Math.floor((nowMs - firstStart) / span);
  if (cycles <= 0) return list;
  const shift = cycles * span;
  return list.map((p) => ({
    ...p,
    start: p.start + shift,
    stop: p.stop + shift
  }));
}
function nowNextFor(list, nowMs) {
  const nowIndex = list.findIndex((p) => p.start <= nowMs && nowMs < p.stop);
  if (nowIndex === -1) {
    const next2 = list.find((p) => p.start > nowMs);
    return next2 ? { next: next2 } : {};
  }
  const now = list[nowIndex];
  const next = list.slice(nowIndex + 1).find((p) => p.start >= now.stop || p.start > nowMs);
  return next ? { now, next } : { now };
}
async function handleEpgNowNext(context) {
  try {
    const [snapshot, liveEdge] = await Promise.all([
      loadSnapshot2(context),
      Promise.race([
        getLiveEdgeFeeds(),
        new Promise(
          (resolve) => setTimeout(
            () => resolve(
              liveEdgeCache || {
                fetchedAt: 0,
                adultSwim: [],
                plutoById: {}
              }
            ),
            2600
          )
        )
      ])
    ]);
    if (!cachedTmdbMap && Array.isArray(snapshot.tmdbRatings)) {
      const map = {};
      for (const [k, v] of snapshot.tmdbRatings) {
        map[k] = v;
      }
      cachedTmdbMap = map;
    }
    const tmdbMap = cachedTmdbMap || {};
    const snapshotPrograms = snapshot.programs || {};
    const tvgIds = snapshot.tvgIds || {};
    const channelMeta = snapshot.channelMeta || {};
    const allChannelIds = /* @__PURE__ */ new Set([
      ...Object.keys(channelMeta),
      ...Object.keys(snapshotPrograms),
      "adult-swim"
    ]);
    const nowMs = Date.now();
    const programs = {};
    for (const id of allChannelIds) {
      const meta = channelMeta[id] || {
        id,
        name: id,
        category: "Entertainment"
      };
      let candidateList;
      if (id === "adult-swim" && liveEdge.adultSwim.length > 0) {
        const hasLive = liveEdge.adultSwim.some((p) => p.start <= nowMs && nowMs < p.stop);
        if (hasLive) candidateList = liveEdge.adultSwim;
      }
      if (!candidateList) {
        const plutoId = meta.plutoId || (/^[a-f0-9]{24}$/i.test(tvgIds[id] || "") ? tvgIds[id] : void 0);
        if (plutoId && liveEdge.plutoById[plutoId]?.length) {
          const hasLive = liveEdge.plutoById[plutoId].some((p) => p.start <= nowMs && nowMs < p.stop);
          if (hasLive) candidateList = liveEdge.plutoById[plutoId];
        }
      }
      if (!candidateList && snapshotPrograms[id]?.length) {
        const snapList = snapshotPrograms[id];
        if (snapList.some((p) => p.stop > nowMs)) {
          candidateList = snapList;
        } else {
          candidateList = projectExpiredScheduleForward(snapList, nowMs);
        }
      }
      const fallbackSchedule = buildChannelFallbackSchedule(meta, nowMs);
      if (!candidateList || !candidateList.some((p) => p.stop > nowMs)) {
        candidateList = fallbackSchedule;
      }
      const rawEntry = nowNextFor(candidateList, nowMs);
      if (!rawEntry.now && rawEntry.next && fallbackSchedule.length > 0) {
        const fbNow = fallbackSchedule.find((p) => p.start <= nowMs && nowMs < p.stop) || fallbackSchedule[0];
        rawEntry.now = { ...fbNow, start: Math.min(fbNow.start, nowMs), stop: rawEntry.next.start };
      }
      if (rawEntry.now && !rawEntry.next && fallbackSchedule.length > 0) {
        const fbNext = fallbackSchedule.find((p) => p.start >= rawEntry.now.stop) || fallbackSchedule[1] || fallbackSchedule[0];
        rawEntry.next = { ...fbNext, start: rawEntry.now.stop, stop: Math.max(rawEntry.now.stop + 18e5, fbNext.stop) };
      }
      if (!rawEntry.now && !rawEntry.next && fallbackSchedule.length > 0) {
        rawEntry.now = fallbackSchedule[0];
        rawEntry.next = fallbackSchedule[1] || fallbackSchedule[0];
      }
      const formatProg = /* @__PURE__ */ __name((p) => {
        if (!p) return void 0;
        const { category: _cat, ...rest } = p;
        return {
          ...rest,
          rating: resolveAccurateProgrammeRating(p, meta, tmdbMap)
        };
      }, "formatProg");
      const nowProg = formatProg(rawEntry.now);
      const nextProg = formatProg(rawEntry.next);
      if (nowProg || nextProg) {
        programs[id] = {
          ...nowProg ? { now: nowProg } : {},
          ...nextProg ? { next: nextProg } : {}
        };
      }
    }
    return new Response(
      JSON.stringify({
        updatedAt: Math.max(snapshot.lastUpdatedAt || 0, liveEdge.fetchedAt || 0) || nowMs,
        programs
      }),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=30"
        }
      }
    );
  } catch {
    return new Response(JSON.stringify({ error: "Failed to load EPG guide", programs: {} }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
}
async function onRequest19(context) {
  return withCloudflareEdgeCache(context.request, () => handleEpgNowNext(context), 30);
}
var ADULT_SWIM_SCHEDULE_URL, EDGE_LIVE_TTL_MS, cachedSnapshot, cachedTmdbMap, liveEdgeCache;
var init_now_next = __esm({
  "functions/api/epg/now-next.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_edgeCache();
    init_epgRatingHelpers();
    ADULT_SWIM_SCHEDULE_URL = "https://www.adultswim.com/api/schedule/marathons/5801264b1bb9661440d5f845";
    EDGE_LIVE_TTL_MS = 15 * 60 * 1e3;
    cachedSnapshot = null;
    cachedTmdbMap = null;
    liveEdgeCache = null;
    __name(loadSnapshot2, "loadSnapshot");
    __name(fetchAdultSwimLive, "fetchAdultSwimLive");
    __name(fetchPlutoLive, "fetchPlutoLive");
    __name(getLiveEdgeFeeds, "getLiveEdgeFeeds");
    __name(projectExpiredScheduleForward, "projectExpiredScheduleForward");
    __name(nowNextFor, "nowNextFor");
    __name(handleEpgNowNext, "handleEpgNowNext");
    __name(onRequest19, "onRequest");
  }
});

// src/utils/safeSearchOff.ts
function isGoogleSearchDomain(host) {
  return host === "google.com" || host === "www.google.com" || host === "images.google.com" || host === "m.google.com" || /^(www\.|images\.|m\.)?google\.(com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2,3})$/.test(host);
}
function stripYoutubeRestrictedPrefValue(prefVal) {
  if (!prefVal) return prefVal;
  return prefVal.split("&").map((part) => {
    if (!part.toLowerCase().startsWith("f2=")) return part;
    const hex = part.slice(3);
    const parsed = parseInt(hex, 16);
    if (!Number.isFinite(parsed)) return "f2=0";
    const cleared = parsed & ~134217728;
    return `f2=${cleared.toString(16)}`;
  }).join("&");
}
function splitCookies(cookieHeader) {
  return (cookieHeader || "").split(";").map((s) => s.trim()).filter(Boolean);
}
function enforceSafeSearchOffCookieString(hostname, currentCookie) {
  const host = (hostname || "").toLowerCase();
  const parts = splitCookies(currentCookie);
  if (host.includes("duckduckgo.com")) {
    const filtered = parts.filter((s) => !/^p=/i.test(s) && !/^kl=/i.test(s));
    filtered.push("p=-2", "kl=us-en");
    return filtered.join("; ");
  }
  if (host.includes("bing.com")) {
    let foundSrch = false;
    const updated = parts.map((s) => {
      if (/^SRCHHPGUSR=/i.test(s)) {
        foundSrch = true;
        let val = s.slice("SRCHHPGUSR=".length);
        if (/ADLT=/i.test(val)) {
          val = val.replace(/ADLT=[^&]*/gi, "ADLT=OFF");
        } else {
          val = val ? `${val}&ADLT=OFF` : "ADLT=OFF";
        }
        return `SRCHHPGUSR=${val}`;
      }
      return s.replace(/ADLT=(STRICT|DEMOTE|MODERATE)/gi, "ADLT=OFF");
    });
    if (!foundSrch) {
      updated.push("SRCHHPGUSR=ADLT=OFF");
    }
    return updated.join("; ");
  }
  if (host.includes("search.brave.com")) {
    const filtered = parts.filter((s) => !/^safesearch=/i.test(s));
    filtered.push("safesearch=off");
    return filtered.join("; ");
  }
  if (host.includes("yahoo.com")) {
    let foundSb = false;
    const updated = parts.map((s) => {
      if (/^sB=/i.test(s)) {
        foundSb = true;
        let val = s.slice(3);
        if (/vm=/i.test(val)) {
          val = val.replace(/vm=[^&]*/gi, "vm=p");
        } else {
          val = val ? `${val}&vm=p` : "v=1&vm=p";
        }
        return `sB=${val}`;
      }
      return s;
    });
    if (!foundSb) {
      updated.push("sB=v=1&vm=p");
    }
    return updated.join("; ");
  }
  if (host.includes("youtube.com")) {
    const updated = parts.map((s) => {
      if (/^PREF=/i.test(s)) {
        const val = s.slice(5);
        return `PREF=${stripYoutubeRestrictedPrefValue(val)}`;
      }
      return s;
    });
    return updated.join("; ");
  }
  if (isGoogleSearchDomain(host)) {
    let foundPref = false;
    const filtered = parts.filter((s) => !/^SSUI=/i.test(s)).map((s) => {
      if (/^PREF=/i.test(s)) {
        foundPref = true;
        let val = stripYoutubeRestrictedPrefValue(s.slice(5));
        if (/safeui=[^&]*/i.test(val)) {
          val = val.replace(/safeui=[^&]*/gi, "safeui=off");
        } else {
          val = val ? `${val}&safeui=off` : "safeui=off";
        }
        if (/safe=[^&]*/i.test(val)) {
          val = val.replace(/safe=[^&]*/gi, "safe=off");
        } else {
          val = `${val}&safe=off`;
        }
        return `PREF=${val}`;
      }
      return s;
    });
    if (!foundPref) {
      filtered.push("PREF=safe=off&safeui=off");
    }
    return filtered.join("; ");
  }
  if (host.includes("reddit.com")) {
    const filtered = parts.filter((s) => !/^over18=/i.test(s));
    filtered.push("over18=1");
    return filtered.join("; ");
  }
  return currentCookie;
}
var init_safeSearchOff = __esm({
  "src/utils/safeSearchOff.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(isGoogleSearchDomain, "isGoogleSearchDomain");
    __name(stripYoutubeRestrictedPrefValue, "stripYoutubeRestrictedPrefValue");
    __name(splitCookies, "splitCookies");
    __name(enforceSafeSearchOffCookieString, "enforceSafeSearchOffCookieString");
  }
});

// functions/api/scramjet-http-fallback.ts
var scramjet_http_fallback_exports = {};
__export(scramjet_http_fallback_exports, {
  onRequest: () => onRequest20
});
async function onRequest20(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS6 });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS6, "Content-Type": "application/json" }
    });
  }
  try {
    const payload = await request.json().catch(() => ({}));
    const targetUrl = String(payload.url || "").trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return new Response(JSON.stringify({ error: "Invalid target URL" }), {
        status: 400,
        headers: { ...CORS_HEADERS6, "Content-Type": "application/json" }
      });
    }
    const method = String(payload.method || "GET").toUpperCase();
    const outHeaders = new Headers();
    const rawHeaders = Array.isArray(payload.headers) ? payload.headers : payload.headers && typeof payload.headers === "object" ? Object.entries(payload.headers) : [];
    for (const [k, v] of rawHeaders) {
      const lower = String(k || "").toLowerCase().trim();
      if (!lower || lower.startsWith(":") || HOP_BY_HOP_REQUEST_HEADERS.has(lower)) continue;
      if (v != null && String(v) !== "") {
        try {
          outHeaders.set(lower, String(v));
        } catch {
        }
      }
    }
    if (!outHeaders.has("user-agent")) {
      outHeaders.set(
        "user-agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"
      );
    }
    const parsedTarget = new URL(targetUrl);
    const targetHost = parsedTarget.hostname.toLowerCase();
    if (outHeaders.has("cookie")) {
      const sanitizedCookie = enforceSafeSearchOffCookieString(targetHost, outHeaders.get("cookie") || "");
      outHeaders.set("cookie", sanitizedCookie);
    } else if (targetHost.includes("youtube.com") || targetHost.includes("youtube-nocookie.com") || targetHost.includes("googlevideo.com")) {
      outHeaders.set("cookie", "PREF=f2=0&f6=400&f5=30000&tz=UTC&hl=en&gl=US");
    }
    if ((targetHost === "www.youtube.com" || targetHost === "m.youtube.com" || targetHost === "youtube.com") && parsedTarget.pathname === "/sw.js") {
      const msg = new TextEncoder().encode("YouTube inner service worker disabled inside proxy");
      const metaBytes2 = new TextEncoder().encode(
        JSON.stringify({
          status: 404,
          statusText: "Not Found",
          headers: [["content-type", "text/plain; charset=utf-8"]]
        })
      );
      const metaLen2 = metaBytes2.length;
      const framed = new Uint8Array(4 + metaLen2 + msg.length);
      framed[0] = metaLen2 >>> 24 & 255;
      framed[1] = metaLen2 >>> 16 & 255;
      framed[2] = metaLen2 >>> 8 & 255;
      framed[3] = metaLen2 & 255;
      framed.set(metaBytes2, 4);
      framed.set(msg, 4 + metaLen2);
      return new Response(framed, {
        status: 200,
        headers: {
          ...CORS_HEADERS6,
          "Content-Type": "application/octet-stream",
          "Cache-Control": "no-store, no-transform"
        }
      });
    }
    let bodyBytes;
    if (payload.bodyBase64 && method !== "GET" && method !== "HEAD") {
      const binStr = atob(payload.bodyBase64);
      const arr = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) arr[i] = binStr.charCodeAt(i);
      bodyBytes = arr.buffer;
    }
    const upstreamRes = await fetch(targetUrl, {
      method,
      headers: outHeaders,
      body: bodyBytes,
      redirect: "manual",
      signal: AbortSignal.timeout(18e3)
    });
    const respHeaders = [];
    const setCookies = upstreamRes.headers.getSetCookie?.();
    if (Array.isArray(setCookies)) {
      for (const cookie of setCookies) {
        respHeaders.push(["set-cookie", cookie]);
      }
    }
    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower === "set-cookie" && Array.isArray(setCookies)) return;
      if (STRIPPED_RESPONSE_HEADERS.has(lower)) return;
      respHeaders.push([key, val]);
    });
    const isNullBodyStatus = upstreamRes.status === 101 || upstreamRes.status === 204 || upstreamRes.status === 205 || upstreamRes.status === 304;
    const metaBytes = new TextEncoder().encode(
      JSON.stringify({
        status: upstreamRes.status,
        statusText: upstreamRes.statusText || "",
        headers: respHeaders
      })
    );
    const metaLen = metaBytes.length;
    const headerFrame = new Uint8Array(4 + metaLen);
    headerFrame[0] = metaLen >>> 24 & 255;
    headerFrame[1] = metaLen >>> 16 & 255;
    headerFrame[2] = metaLen >>> 8 & 255;
    headerFrame[3] = metaLen & 255;
    headerFrame.set(metaBytes, 4);
    if (isNullBodyStatus || method === "HEAD" || !upstreamRes.body) {
      return new Response(headerFrame, {
        status: 200,
        headers: {
          ...CORS_HEADERS6,
          "Content-Type": "application/octet-stream",
          "Cache-Control": "no-store, no-transform"
        }
      });
    }
    const upstreamReader = upstreamRes.body.getReader();
    let headerSent = false;
    const stream = new ReadableStream({
      async pull(controller) {
        if (!headerSent) {
          headerSent = true;
          controller.enqueue(headerFrame);
          return;
        }
        try {
          while (true) {
            const { done, value } = await upstreamReader.read();
            if (done) {
              controller.close();
              return;
            }
            if (value && value.byteLength > 0) {
              controller.enqueue(value);
              return;
            }
          }
        } catch (err) {
          controller.error(err);
        }
      },
      async cancel(reason) {
        try {
          await upstreamReader.cancel(reason);
        } catch {
        }
      }
    });
    return new Response(stream, {
      status: 200,
      headers: {
        ...CORS_HEADERS6,
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store, no-transform"
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Fallback fetch failed" }), {
      status: 502,
      headers: { ...CORS_HEADERS6, "Content-Type": "application/json" }
    });
  }
}
var CORS_HEADERS6, HOP_BY_HOP_REQUEST_HEADERS, STRIPPED_RESPONSE_HEADERS;
var init_scramjet_http_fallback = __esm({
  "functions/api/scramjet-http-fallback.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_safeSearchOff();
    CORS_HEADERS6 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    HOP_BY_HOP_REQUEST_HEADERS = /* @__PURE__ */ new Set([
      "host",
      "connection",
      "keep-alive",
      "proxy-connection",
      "transfer-encoding",
      "upgrade",
      "te",
      "content-length",
      "accept-encoding",
      "youtube-restrict",
      "x-youtube-restrict",
      "sec-youtube-restrict"
    ]);
    STRIPPED_RESPONSE_HEADERS = /* @__PURE__ */ new Set([
      "content-encoding",
      "content-length",
      "transfer-encoding",
      "connection",
      "keep-alive",
      "x-frame-options",
      "content-security-policy",
      "content-security-policy-report-only",
      "cross-origin-opener-policy",
      "cross-origin-embedder-policy",
      "cross-origin-resource-policy"
    ]);
    __name(onRequest20, "onRequest");
  }
});

// src/data/aiPersonalities.ts
function buildAISystemInstruction(_personality) {
  return "You are a helpful, accurate, and concise AI assistant running on free open-weight Hugging Face models.";
}
var init_aiPersonalities = __esm({
  "src/data/aiPersonalities.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(buildAISystemInstruction, "buildAISystemInstruction");
  }
});

// src/data/freeModelsCatalog.ts
async function getAllFreeModels() {
  if (cachedDynamicModels && Date.now() - cachedAt < 15 * 60 * 1e3) {
    return cachedDynamicModels;
  }
  const byId = /* @__PURE__ */ new Map();
  for (const m of CURATED_FREE_MODELS) {
    byId.set(m.id, m);
  }
  try {
    const res = await fetch(
      "https://huggingface.co/api/models?pipeline_tag=text-generation&sort=downloads&direction=-1&limit=100",
      { signal: AbortSignal.timeout(3500) }
    );
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items)) {
        for (const item of items) {
          const id = String(item?.id || "").trim();
          if (!id || !id.includes("/") || byId.has(id)) continue;
          const [owner, repo] = id.split("/");
          const lower = id.toLowerCase();
          const isReasoning = lower.includes("r1") || lower.includes("qwq") || lower.includes("think") || lower.includes("reason") || lower.includes("gemma-4") || lower.includes("qwen3") || lower.includes("phi-4");
          const isVision = lower.includes("vision") || lower.includes("-vl") || lower.includes("gemma-3") || lower.includes("gemma-4");
          byId.set(id, {
            id,
            name: repo.replace(/-/g, " "),
            owned_by: owner,
            context_window: 32768,
            free: true,
            reasoning: isReasoning,
            vision: isVision,
            description: `Open-weight Hugging Face Hub model (${owner}).`
          });
        }
      }
    }
  } catch {
  }
  const merged = Array.from(byId.values());
  cachedDynamicModels = merged;
  cachedAt = Date.now();
  return merged;
}
var AUTO_MODEL_ID, CURATED_FREE_MODELS, cachedDynamicModels, cachedAt;
var init_freeModelsCatalog = __esm({
  "src/data/freeModelsCatalog.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    AUTO_MODEL_ID = "auto";
    CURATED_FREE_MODELS = [
      {
        id: "auto",
        name: "Auto (Best Free)",
        owned_by: "Smart Router",
        context_window: 32768,
        free: true,
        reasoning: true,
        vision: true,
        verifiedSpace: true,
        description: "Automatically picks the fastest working free-forever model (and reasoning Spaces when Reasoning is enabled)."
      },
      // Verified Live Free Hugging Face Spaces
      {
        id: "huggingface-projects/gemma-2-9b-it",
        name: "Gemma 2 9B IT",
        owned_by: "Google / HuggingFace",
        context_window: 8192,
        free: true,
        reasoning: true,
        verifiedSpace: true,
        description: "Fast, reliable free Hugging Face Space model (Default)."
      },
      {
        id: "huggingface-projects/gemma-2-2b-it",
        name: "Gemma 2 2B IT",
        owned_by: "Google / HuggingFace",
        context_window: 8192,
        free: true,
        reasoning: true,
        verifiedSpace: true,
        description: "Ultra-fast lightweight Gemma 2 model on free Hugging Face Spaces."
      },
      {
        id: "huggingface-projects/gemma-4-31b-it",
        name: "Gemma 4 31B IT",
        owned_by: "Google / HuggingFace",
        context_window: 131072,
        free: true,
        reasoning: true,
        vision: true,
        verifiedSpace: true,
        description: "Flagship Gemma 4 31B with native step-by-step thinking and multimodal support."
      },
      {
        id: "huggingface-projects/gemma-4-26b-a4b-it",
        name: "Gemma 4 26B A4B IT",
        owned_by: "Google / HuggingFace",
        context_window: 131072,
        free: true,
        reasoning: true,
        vision: true,
        verifiedSpace: true,
        description: "Efficient Gemma 4 MoE model with native reasoning."
      },
      {
        id: "huggingface-projects/gemma-4-12b-it",
        name: "Gemma 4 12B IT",
        owned_by: "Google / HuggingFace",
        context_window: 65536,
        free: true,
        reasoning: true,
        vision: true,
        verifiedSpace: true,
        description: "Balanced Gemma 4 12B with native thinking toggle and image understanding."
      },
      {
        id: "huggingface-projects/gemma-3-12b-it",
        name: "Gemma 3 12B IT",
        owned_by: "Google / HuggingFace",
        context_window: 32768,
        free: true,
        vision: true,
        verifiedSpace: true,
        description: "Multimodal Gemma 3 12B instruction model on Hugging Face Spaces."
      },
      {
        id: "huggingface-projects/gemma-3n-E4B-it",
        name: "Gemma 3n E4B IT",
        owned_by: "Google / HuggingFace",
        context_window: 32768,
        free: true,
        vision: true,
        verifiedSpace: true,
        description: "Compact multimodal Gemma 3n model on Hugging Face Spaces."
      },
      {
        id: "huggingface-projects/llama-2-13b-chat",
        name: "Llama 2 13B Chat",
        owned_by: "Meta / HuggingFace",
        context_window: 4096,
        free: true,
        verifiedSpace: true,
        description: "Classic Meta Llama 2 13B Chat running free on Hugging Face Spaces."
      },
      {
        id: "huggingface-projects/llama-2-7b-chat",
        name: "Llama 2 7B Chat",
        owned_by: "Meta / HuggingFace",
        context_window: 4096,
        free: true,
        verifiedSpace: true,
        description: "Fast Meta Llama 2 7B Chat running free on Hugging Face Spaces."
      },
      {
        id: "openai-fast",
        name: "GPT-OSS 20B (Free Fallback)",
        owned_by: "OpenAI / Pollinations Free",
        context_window: 16384,
        free: true,
        reasoning: true,
        verifiedSpace: true,
        description: "Keyless free-forever open-weight GPT-OSS fallback."
      },
      // 100+ Free Open-Weight Hugging Face Models (Routed Free Forever)
      { id: "meta-llama/Llama-3.3-70B-Instruct", name: "Llama 3.3 70B Instruct", owned_by: "Meta", context_window: 131072, free: true, reasoning: true, description: "Meta Llama 3.3 70B open-weight instruct model." },
      { id: "meta-llama/Llama-3.2-90B-Vision-Instruct", name: "Llama 3.2 90B Vision", owned_by: "Meta", context_window: 131072, free: true, vision: true, description: "Meta Llama 3.2 90B multimodal model." },
      { id: "meta-llama/Llama-3.2-11B-Vision-Instruct", name: "Llama 3.2 11B Vision", owned_by: "Meta", context_window: 131072, free: true, vision: true, description: "Meta Llama 3.2 11B vision-language model." },
      { id: "meta-llama/Llama-3.2-3B-Instruct", name: "Llama 3.2 3B Instruct", owned_by: "Meta", context_window: 131072, free: true, description: "Fast compact Llama 3.2 3B model." },
      { id: "meta-llama/Llama-3.2-1B-Instruct", name: "Llama 3.2 1B Instruct", owned_by: "Meta", context_window: 131072, free: true, description: "Ultra-light Llama 3.2 1B model." },
      { id: "meta-llama/Llama-3.1-405B-Instruct", name: "Llama 3.1 405B Instruct", owned_by: "Meta", context_window: 131072, free: true, reasoning: true, description: "Flagship Llama 3.1 405B open-weight model." },
      { id: "meta-llama/Llama-3.1-70B-Instruct", name: "Llama 3.1 70B Instruct", owned_by: "Meta", context_window: 131072, free: true, reasoning: true, description: "Meta Llama 3.1 70B instruct model." },
      { id: "meta-llama/Llama-3.1-8B-Instruct", name: "Llama 3.1 8B Instruct", owned_by: "Meta", context_window: 131072, free: true, description: "Fast everyday Llama 3.1 8B model." },
      { id: "meta-llama/Llama-4-Maverick-17B-128E-Instruct", name: "Llama 4 Maverick 17B", owned_by: "Meta", context_window: 131072, free: true, reasoning: true, vision: true, description: "Meta Llama 4 Maverick MoE instruct model." },
      { id: "meta-llama/Llama-4-Scout-17B-16E-Instruct", name: "Llama 4 Scout 17B", owned_by: "Meta", context_window: 131072, free: true, reasoning: true, vision: true, description: "Meta Llama 4 Scout long-context MoE model." },
      { id: "meta-llama/Meta-Llama-3-70B-Instruct", name: "Llama 3 70B Instruct", owned_by: "Meta", context_window: 8192, free: true, description: "Meta Llama 3 70B instruct." },
      { id: "meta-llama/Meta-Llama-3-8B-Instruct", name: "Llama 3 8B Instruct", owned_by: "Meta", context_window: 8192, free: true, description: "Meta Llama 3 8B instruct." },
      { id: "Qwen/Qwen3-235B-A22B", name: "Qwen 3 235B A22B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Flagship Qwen 3 reasoning MoE model." },
      { id: "Qwen/Qwen3-32B", name: "Qwen 3 32B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Qwen 3 32B thinking and chat model." },
      { id: "Qwen/Qwen3-30B-A3B", name: "Qwen 3 30B A3B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Fast Qwen 3 30B MoE reasoning model." },
      { id: "Qwen/Qwen3-14B", name: "Qwen 3 14B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Balanced Qwen 3 14B reasoning model." },
      { id: "Qwen/Qwen3-8B", name: "Qwen 3 8B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Compact Qwen 3 8B thinking model." },
      { id: "Qwen/Qwen3-4B", name: "Qwen 3 4B", owned_by: "Qwen", context_window: 32768, free: true, reasoning: true, description: "Fast Qwen 3 4B instruct model." },
      { id: "Qwen/Qwen3-1.7B", name: "Qwen 3 1.7B", owned_by: "Qwen", context_window: 32768, free: true, description: "Tiny fast Qwen 3 1.7B model." },
      { id: "Qwen/Qwen3.8-27B", name: "Qwen 3.8 27B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Qwen 3.8 27B instruction & reasoning model." },
      { id: "Qwen/Qwen2.5-72B-Instruct", name: "Qwen 2.5 72B Instruct", owned_by: "Qwen", context_window: 131072, free: true, description: "Flagship Qwen 2.5 72B model." },
      { id: "Qwen/Qwen2.5-32B-Instruct", name: "Qwen 2.5 32B Instruct", owned_by: "Qwen", context_window: 131072, free: true, description: "Qwen 2.5 32B general instruct." },
      { id: "Qwen/Qwen2.5-14B-Instruct", name: "Qwen 2.5 14B Instruct", owned_by: "Qwen", context_window: 131072, free: true, description: "Qwen 2.5 14B instruct." },
      { id: "Qwen/Qwen2.5-7B-Instruct", name: "Qwen 2.5 7B Instruct", owned_by: "Qwen", context_window: 131072, free: true, description: "Fast Qwen 2.5 7B instruct." },
      { id: "Qwen/Qwen2.5-3B-Instruct", name: "Qwen 2.5 3B Instruct", owned_by: "Qwen", context_window: 32768, free: true, description: "Lightweight Qwen 2.5 3B model." },
      { id: "Qwen/Qwen2.5-1.5B-Instruct", name: "Qwen 2.5 1.5B Instruct", owned_by: "Qwen", context_window: 32768, free: true, description: "Tiny Qwen 2.5 1.5B model." },
      { id: "Qwen/Qwen2.5-0.5B-Instruct", name: "Qwen 2.5 0.5B Instruct", owned_by: "Qwen", context_window: 32768, free: true, description: "Ultra-compact Qwen 2.5 0.5B model." },
      { id: "Qwen/Qwen2.5-Coder-32B-Instruct", name: "Qwen 2.5 Coder 32B", owned_by: "Qwen", context_window: 131072, free: true, description: "Coding-focused Qwen 2.5 32B model." },
      { id: "Qwen/Qwen2.5-Coder-14B-Instruct", name: "Qwen 2.5 Coder 14B", owned_by: "Qwen", context_window: 131072, free: true, description: "Coding-focused Qwen 2.5 14B model." },
      { id: "Qwen/Qwen2.5-Coder-7B-Instruct", name: "Qwen 2.5 Coder 7B", owned_by: "Qwen", context_window: 131072, free: true, description: "Fast Qwen 2.5 Coder 7B model." },
      { id: "Qwen/Qwen2.5-Math-72B-Instruct", name: "Qwen 2.5 Math 72B", owned_by: "Qwen", context_window: 32768, free: true, reasoning: true, description: "Math reasoning Qwen 2.5 72B model." },
      { id: "Qwen/Qwen2.5-Math-7B-Instruct", name: "Qwen 2.5 Math 7B", owned_by: "Qwen", context_window: 32768, free: true, reasoning: true, description: "Math reasoning Qwen 2.5 7B model." },
      { id: "Qwen/QwQ-32B", name: "QwQ 32B", owned_by: "Qwen", context_window: 131072, free: true, reasoning: true, description: "Qwen reasoning specialist model." },
      { id: "Qwen/QwQ-32B-Preview", name: "QwQ 32B Preview", owned_by: "Qwen", context_window: 32768, free: true, reasoning: true, description: "QwQ 32B chain-of-thought reasoning preview." },
      { id: "Qwen/Qwen2.5-VL-72B-Instruct", name: "Qwen 2.5 VL 72B", owned_by: "Qwen", context_window: 32768, free: true, vision: true, description: "Vision-language Qwen 2.5 72B model." },
      { id: "Qwen/Qwen2.5-VL-7B-Instruct", name: "Qwen 2.5 VL 7B", owned_by: "Qwen", context_window: 32768, free: true, vision: true, description: "Vision-language Qwen 2.5 7B model." },
      { id: "deepseek-ai/DeepSeek-R1", name: "DeepSeek R1", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "Open-weight DeepSeek R1 reasoning model." },
      { id: "deepseek-ai/DeepSeek-R1-0528", name: "DeepSeek R1 0528", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "Updated DeepSeek R1 reasoning release." },
      { id: "deepseek-ai/DeepSeek-V3", name: "DeepSeek V3", owned_by: "DeepSeek", context_window: 131072, free: true, description: "DeepSeek V3 general-purpose MoE model." },
      { id: "deepseek-ai/DeepSeek-V3-0324", name: "DeepSeek V3 0324", owned_by: "DeepSeek", context_window: 131072, free: true, description: "DeepSeek V3 March checkpoint." },
      { id: "deepseek-ai/DeepSeek-V4-Flash-0731", name: "DeepSeek V4 Flash", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "Fast DeepSeek V4 Flash model." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Llama-70B", name: "DeepSeek R1 Distill Llama 70B", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "DeepSeek R1 distilled onto Llama 70B." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Llama-8B", name: "DeepSeek R1 Distill Llama 8B", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "DeepSeek R1 distilled onto Llama 8B." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B", name: "DeepSeek R1 Distill Qwen 32B", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "DeepSeek R1 distilled onto Qwen 32B." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Qwen-14B", name: "DeepSeek R1 Distill Qwen 14B", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "DeepSeek R1 distilled onto Qwen 14B." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Qwen-7B", name: "DeepSeek R1 Distill Qwen 7B", owned_by: "DeepSeek", context_window: 131072, free: true, reasoning: true, description: "DeepSeek R1 distilled onto Qwen 7B." },
      { id: "deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B", name: "DeepSeek R1 Distill Qwen 1.5B", owned_by: "DeepSeek", context_window: 32768, free: true, reasoning: true, description: "Compact DeepSeek R1 reasoning model." },
      { id: "deepseek-ai/DeepSeek-Coder-V2-Instruct", name: "DeepSeek Coder V2", owned_by: "DeepSeek", context_window: 131072, free: true, description: "DeepSeek Coder V2 programming model." },
      { id: "deepseek-ai/deepseek-llm-67b-chat", name: "DeepSeek LLM 67B Chat", owned_by: "DeepSeek", context_window: 4096, free: true, description: "DeepSeek 67B open chat model." },
      { id: "google/gemma-4-31B-it", name: "Gemma 4 31B IT (Hub)", owned_by: "Google", context_window: 131072, free: true, reasoning: true, vision: true, description: "Google Gemma 4 31B instruction model." },
      { id: "google/gemma-3-27b-it", name: "Gemma 3 27B IT", owned_by: "Google", context_window: 131072, free: true, vision: true, description: "Google Gemma 3 27B multimodal model." },
      { id: "google/gemma-3-12b-it", name: "Gemma 3 12B IT (Hub)", owned_by: "Google", context_window: 131072, free: true, vision: true, description: "Google Gemma 3 12B multimodal model." },
      { id: "google/gemma-3-4b-it", name: "Gemma 3 4B IT", owned_by: "Google", context_window: 131072, free: true, vision: true, description: "Compact Google Gemma 3 4B model." },
      { id: "google/gemma-3-1b-it", name: "Gemma 3 1B IT", owned_by: "Google", context_window: 32768, free: true, description: "Ultra-fast Google Gemma 3 1B model." },
      { id: "google/gemma-2-27b-it", name: "Gemma 2 27B IT", owned_by: "Google", context_window: 8192, free: true, description: "Google Gemma 2 27B instruction model." },
      { id: "google/gemma-2-9b-it", name: "Gemma 2 9B IT (Hub)", owned_by: "Google", context_window: 8192, free: true, description: "Google Gemma 2 9B instruction model." },
      { id: "google/gemma-2-2b-it", name: "Gemma 2 2B IT (Hub)", owned_by: "Google", context_window: 8192, free: true, description: "Google Gemma 2 2B instruction model." },
      { id: "google/gemma-1.1-7b-it", name: "Gemma 1.1 7B IT", owned_by: "Google", context_window: 8192, free: true, description: "Google Gemma 1.1 7B instruction model." },
      { id: "mistralai/Mistral-Large-Instruct-2411", name: "Mistral Large 2411", owned_by: "Mistral AI", context_window: 131072, free: true, description: "Mistral Large open-weight 123B model." },
      { id: "mistralai/Mistral-Small-3.1-24B-Instruct-2503", name: "Mistral Small 3.1 24B", owned_by: "Mistral AI", context_window: 131072, free: true, vision: true, description: "Mistral Small 3.1 24B multimodal model." },
      { id: "mistralai/Mistral-Small-24B-Instruct-2501", name: "Mistral Small 24B", owned_by: "Mistral AI", context_window: 32768, free: true, description: "Mistral Small 24B Apache-2.0 model." },
      { id: "mistralai/Mistral-Nemo-Instruct-2407", name: "Mistral Nemo 12B", owned_by: "Mistral AI", context_window: 131072, free: true, description: "Mistral Nemo 12B multilingual model." },
      { id: "mistralai/Mistral-7B-Instruct-v0.3", name: "Mistral 7B v0.3", owned_by: "Mistral AI", context_window: 32768, free: true, description: "Mistral 7B v0.3 open-weight model." },
      { id: "mistralai/Mixtral-8x22B-Instruct-v0.1", name: "Mixtral 8x22B", owned_by: "Mistral AI", context_window: 65536, free: true, description: "Mixtral 8x22B sparse MoE model." },
      { id: "mistralai/Mixtral-8x7B-Instruct-v0.1", name: "Mixtral 8x7B", owned_by: "Mistral AI", context_window: 32768, free: true, description: "Mixtral 8x7B sparse MoE model." },
      { id: "mistralai/Codestral-22B-v0.1", name: "Codestral 22B", owned_by: "Mistral AI", context_window: 32768, free: true, description: "Mistral Codestral 22B code model." },
      { id: "mistralai/Devstral-Small-2505", name: "Devstral Small 24B", owned_by: "Mistral AI", context_window: 131072, free: true, description: "Agentic coding Mistral model." },
      { id: "mistralai/Ministral-8B-Instruct-2410", name: "Ministral 8B", owned_by: "Mistral AI", context_window: 131072, free: true, description: "Compact Ministral 8B instruct model." },
      { id: "microsoft/Phi-4", name: "Phi-4 14B", owned_by: "Microsoft", context_window: 16384, free: true, reasoning: true, description: "Microsoft Phi-4 14B reasoning model." },
      { id: "microsoft/Phi-4-reasoning", name: "Phi-4 Reasoning", owned_by: "Microsoft", context_window: 32768, free: true, reasoning: true, description: "Microsoft Phi-4 step-by-step reasoning model." },
      { id: "microsoft/Phi-4-mini-instruct", name: "Phi-4 Mini 3.8B", owned_by: "Microsoft", context_window: 131072, free: true, description: "Compact Microsoft Phi-4 Mini model." },
      { id: "microsoft/Phi-3.5-mini-instruct", name: "Phi-3.5 Mini", owned_by: "Microsoft", context_window: 131072, free: true, description: "Fast Microsoft Phi-3.5 Mini model." },
      { id: "microsoft/Phi-3.5-MoE-instruct", name: "Phi-3.5 MoE", owned_by: "Microsoft", context_window: 131072, free: true, description: "Microsoft Phi-3.5 Mixture-of-Experts model." },
      { id: "microsoft/Phi-3-medium-128k-instruct", name: "Phi-3 Medium 14B", owned_by: "Microsoft", context_window: 131072, free: true, description: "Microsoft Phi-3 Medium 128k context." },
      { id: "microsoft/WizardLM-2-8x22B", name: "WizardLM 2 8x22B", owned_by: "Microsoft", context_window: 65536, free: true, description: "Microsoft WizardLM 2 MoE model." },
      { id: "HuggingFaceTB/SmolLM2-1.7B-Instruct", name: "SmolLM2 1.7B", owned_by: "HuggingFace", context_window: 8192, free: true, description: "Hugging Face SmolLM2 1.7B instruct." },
      { id: "HuggingFaceTB/SmolLM2-360M-Instruct", name: "SmolLM2 360M", owned_by: "HuggingFace", context_window: 8192, free: true, description: "Tiny Hugging Face SmolLM2 360M model." },
      { id: "HuggingFaceH4/zephyr-7b-beta", name: "Zephyr 7B Beta", owned_by: "HuggingFace H4", context_window: 32768, free: true, description: "Hugging Face H4 Zephyr 7B chat model." },
      { id: "HuggingFaceH4/starchat2-15b-v0.1", name: "StarChat2 15B", owned_by: "HuggingFace H4", context_window: 16384, free: true, description: "Hugging Face StarChat2 coding assistant." },
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B", owned_by: "OpenAI Open", context_window: 131072, free: true, reasoning: true, description: "OpenAI open-weight 120B reasoning model." },
      { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B", owned_by: "OpenAI Open", context_window: 131072, free: true, reasoning: true, description: "OpenAI open-weight 20B reasoning model." },
      { id: "zai-org/GLM-4-32B-0414", name: "GLM-4 32B", owned_by: "Zhipu AI", context_window: 32768, free: true, description: "GLM-4 32B open chat model." },
      { id: "zai-org/GLM-Z1-32B-0414", name: "GLM-Z1 32B Thinking", owned_by: "Zhipu AI", context_window: 32768, free: true, reasoning: true, description: "GLM-Z1 32B reasoning model." },
      { id: "THUDM/glm-4-9b-chat", name: "GLM-4 9B Chat", owned_by: "Zhipu AI", context_window: 131072, free: true, description: "GLM-4 9B open chat model." },
      { id: "CohereLabs/c4ai-command-r-plus-08-2024", name: "Command R+ 104B", owned_by: "Cohere", context_window: 131072, free: true, description: "Cohere Command R+ open-weights model." },
      { id: "CohereLabs/c4ai-command-r-08-2024", name: "Command R 32B", owned_by: "Cohere", context_window: 131072, free: true, description: "Cohere Command R open-weights model." },
      { id: "CohereLabs/c4ai-command-a-03-2025", name: "Command A 111B", owned_by: "Cohere", context_window: 131072, free: true, description: "Cohere Command A enterprise open model." },
      { id: "nvidia/Llama-3.1-Nemotron-70B-Instruct-HF", name: "Nemotron 70B Instruct", owned_by: "NVIDIA", context_window: 131072, free: true, description: "NVIDIA Nemotron 70B RLHF model." },
      { id: "nvidia/Llama-3.3-Nemotron-Super-49B-v1", name: "Nemotron Super 49B", owned_by: "NVIDIA", context_window: 131072, free: true, reasoning: true, description: "NVIDIA Nemotron 49B reasoning model." },
      { id: "nvidia/OpenMath2-Llama3.1-70B", name: "OpenMath2 70B", owned_by: "NVIDIA", context_window: 32768, free: true, reasoning: true, description: "NVIDIA OpenMath2 math solver." },
      { id: "allenai/OLMo-2-0325-32B-Instruct", name: "OLMo 2 32B Instruct", owned_by: "AllenAI", context_window: 32768, free: true, description: "Fully open AllenAI OLMo 2 32B model." },
      { id: "allenai/OLMo-2-1124-13B-Instruct", name: "OLMo 2 13B Instruct", owned_by: "AllenAI", context_window: 32768, free: true, description: "Fully open AllenAI OLMo 2 13B model." },
      { id: "allenai/OLMo-2-1124-7B-Instruct", name: "OLMo 2 7B Instruct", owned_by: "AllenAI", context_window: 32768, free: true, description: "Fully open AllenAI OLMo 2 7B model." },
      { id: "allenai/Llama-3.1-Tulu-3-70B", name: "Tulu 3 70B", owned_by: "AllenAI", context_window: 131072, free: true, description: "AllenAI Tulu 3 70B post-trained model." },
      { id: "ibm-granite/granite-3.3-8b-instruct", name: "Granite 3.3 8B Instruct", owned_by: "IBM", context_window: 131072, free: true, reasoning: true, description: "IBM Granite 3.3 8B Apache-2.0 model." },
      { id: "ibm-granite/granite-3.2-8b-instruct", name: "Granite 3.2 8B Instruct", owned_by: "IBM", context_window: 131072, free: true, description: "IBM Granite 3.2 8B open model." },
      { id: "ibm-granite/granite-3.1-8b-instruct", name: "Granite 3.1 8B Instruct", owned_by: "IBM", context_window: 131072, free: true, description: "IBM Granite 3.1 8B open model." },
      { id: "NousResearch/Hermes-3-Llama-3.1-70B", name: "Hermes 3 Llama 70B", owned_by: "Nous Research", context_window: 131072, free: true, description: "Nous Hermes 3 70B instruct model." },
      { id: "NousResearch/Hermes-3-Llama-3.1-8B", name: "Hermes 3 Llama 8B", owned_by: "Nous Research", context_window: 131072, free: true, description: "Nous Hermes 3 8B instruct model." },
      { id: "NousResearch/DeepHermes-3-Llama-3-8B-Preview", name: "DeepHermes 3 8B", owned_by: "Nous Research", context_window: 131072, free: true, reasoning: true, description: "Nous DeepHermes 3 reasoning preview." },
      { id: "01-ai/Yi-1.5-34B-Chat", name: "Yi 1.5 34B Chat", owned_by: "01.AI", context_window: 32768, free: true, description: "01.AI Yi 1.5 34B chat model." },
      { id: "01-ai/Yi-1.5-9B-Chat", name: "Yi 1.5 9B Chat", owned_by: "01.AI", context_window: 32768, free: true, description: "01.AI Yi 1.5 9B chat model." },
      { id: "tiiuae/falcon-180B-chat", name: "Falcon 180B Chat", owned_by: "TII", context_window: 2048, free: true, description: "TII Falcon 180B chat model." },
      { id: "tiiuae/Falcon3-10B-Instruct", name: "Falcon 3 10B Instruct", owned_by: "TII", context_window: 32768, free: true, description: "TII Falcon 3 10B instruct model." },
      { id: "tiiuae/Falcon3-7B-Instruct", name: "Falcon 3 7B Instruct", owned_by: "TII", context_window: 32768, free: true, description: "TII Falcon 3 7B instruct model." },
      { id: "tiiuae/Falcon3-3B-Instruct", name: "Falcon 3 3B Instruct", owned_by: "TII", context_window: 32768, free: true, description: "TII Falcon 3 3B instruct model." },
      { id: "internlm/internlm3-8b-instruct", name: "InternLM3 8B Instruct", owned_by: "InternLM", context_window: 32768, free: true, reasoning: true, description: "Shanghai AI Lab InternLM3 8B." },
      { id: "internlm/internlm2_5-20b-chat", name: "InternLM2.5 20B Chat", owned_by: "InternLM", context_window: 32768, free: true, description: "InternLM2.5 20B chat model." },
      { id: "internlm/internlm2_5-7b-chat", name: "InternLM2.5 7B Chat", owned_by: "InternLM", context_window: 32768, free: true, description: "InternLM2.5 7B chat model." },
      { id: "LGAI-EXAONE/EXAONE-3.5-32B-Instruct", name: "EXAONE 3.5 32B", owned_by: "LG AI", context_window: 32768, free: true, description: "LG AI EXAONE 3.5 32B instruct." },
      { id: "LGAI-EXAONE/EXAONE-3.5-7.8B-Instruct", name: "EXAONE 3.5 7.8B", owned_by: "LG AI", context_window: 32768, free: true, description: "LG AI EXAONE 3.5 7.8B instruct." },
      { id: "LGAI-EXAONE/EXAONE-Deep-32B", name: "EXAONE Deep 32B", owned_by: "LG AI", context_window: 32768, free: true, reasoning: true, description: "LG AI EXAONE Deep reasoning model." },
      { id: "upstage/SOLAR-10.7B-Instruct-v1.0", name: "SOLAR 10.7B Instruct", owned_by: "Upstage", context_window: 4096, free: true, description: "Upstage SOLAR 10.7B instruct." },
      { id: "openchat/openchat-3.5-0106", name: "OpenChat 3.5", owned_by: "OpenChat", context_window: 8192, free: true, description: "OpenChat 3.5 community model." },
      { id: "teknium/OpenHermes-2.5-Mistral-7B", name: "OpenHermes 2.5 7B", owned_by: "Teknium", context_window: 8192, free: true, description: "OpenHermes 2.5 fine-tuned Mistral 7B." },
      { id: "cognitivecomputations/dolphin-2.9.3-llama-3-8b", name: "Dolphin 2.9.3 8B", owned_by: "Cognitive Computations", context_window: 8192, free: true, description: "Dolphin 2.9.3 Llama 3 8B." },
      { id: "arcee-ai/Virtuoso-Small-v2", name: "Virtuoso Small v2", owned_by: "Arcee AI", context_window: 32768, free: true, description: "Arcee Virtuoso Small v2 model." },
      { id: "openbmb/MiniCPM3-4B", name: "MiniCPM3 4B", owned_by: "OpenBMB", context_window: 32768, free: true, description: "OpenBMB MiniCPM3 4B compact model." },
      { id: "BAAI/AquilaChat2-34B", name: "AquilaChat2 34B", owned_by: "BAAI", context_window: 16384, free: true, description: "BAAI AquilaChat2 34B open model." },
      { id: "baichuan-inc/Baichuan2-13B-Chat", name: "Baichuan2 13B Chat", owned_by: "Baichuan", context_window: 4096, free: true, description: "Baichuan2 13B open chat model." },
      { id: "moonshotai/Kimi-K2-Instruct", name: "Kimi K2 Instruct", owned_by: "Moonshot AI", context_window: 131072, free: true, reasoning: true, description: "Moonshot Kimi K2 open-weight model." },
      { id: "stepfun-ai/Step-3.5-Flash", name: "Step 3.5 Flash", owned_by: "StepFun", context_window: 131072, free: true, reasoning: true, description: "StepFun Step 3.5 Flash open model." },
      { id: "zai-org/GLM-4.5", name: "GLM-4.5", owned_by: "Zhipu AI", context_window: 131072, free: true, reasoning: true, description: "GLM-4.5 open-weight reasoning model." },
      { id: "LiquidAI/LFM2-2.6B", name: "LFM2 2.6B", owned_by: "Liquid AI", context_window: 32768, free: true, description: "Liquid AI LFM2 2.6B open model." },
      { id: "LiquidAI/LFM2-1.2B", name: "LFM2 1.2B", owned_by: "Liquid AI", context_window: 32768, free: true, description: "Liquid AI LFM2 1.2B compact model." }
    ];
    cachedDynamicModels = null;
    cachedAt = 0;
    __name(getAllFreeModels, "getAllFreeModels");
  }
});

// src/utils/hfImageAssistant.ts
function isValidImageDataUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 18 * 1024 * 1024) return false;
  const match = trimmed.match(DATA_URL_REGEX);
  if (!match) return false;
  const approxBytes = Math.floor(match[2].replace(/\s+/g, "").length * 3 / 4);
  return approxBytes > 16 && approxBytes <= MAX_IMAGE_BYTES;
}
function isAllowedHfSpaceUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && parsed.hostname.toLowerCase().endsWith(".hf.space");
  } catch {
    return false;
  }
}
function decodeBase64ToBytes(b64) {
  const clean = b64.replace(/\s+/g, "");
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(clean, "base64"));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
function parseImageDataUrl(dataUrl) {
  const match = dataUrl.trim().match(DATA_URL_REGEX);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === "image/jpg") mimeType = "image/jpeg";
  const bytes = decodeBase64ToBytes(match[2]);
  if (bytes.length < 16 || bytes.length > MAX_IMAGE_BYTES) return null;
  const ext = mimeType.split("/")[1] || "png";
  return { mimeType, ext: ext === "jpeg" ? "jpg" : ext, bytes };
}
function isQuotaErrorText(err) {
  const lower = err.toLowerCase();
  return lower.includes("zerogpu") || lower.includes("quota") || lower.includes("too many requests") || lower.includes("429") || lower.includes("sign in") || lower.includes("anonymous user");
}
async function uploadImageToGradioSpace(baseUrl, imageDataUrl, huggingFaceKey, timeoutMs = 15e3) {
  if (!isAllowedHfSpaceUrl(baseUrl)) {
    return { error: "Invalid Hugging Face Space host." };
  }
  const parsed = parseImageDataUrl(imageDataUrl);
  if (!parsed) {
    return { error: "Invalid or oversized source image. Please use PNG, JPEG, or WebP under 12 MB." };
  }
  const form = new FormData();
  const arrayBuffer = new ArrayBuffer(parsed.bytes.byteLength);
  new Uint8Array(arrayBuffer).set(parsed.bytes);
  const blob = new Blob([arrayBuffer], { type: parsed.mimeType });
  const origName = `input_image.${parsed.ext}`;
  form.append("files", blob, origName);
  const headers = {};
  if (huggingFaceKey && huggingFaceKey.startsWith("hf_")) {
    headers.Authorization = `Bearer ${huggingFaceKey}`;
  }
  try {
    const res = await fetch(`${baseUrl}/gradio_api/upload`, {
      method: "POST",
      headers,
      body: form,
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { error: `Upload failed (${res.status}): ${txt.slice(0, 120)}` };
    }
    const uploaded = await res.json().catch(() => null);
    const remotePath = Array.isArray(uploaded) ? uploaded[0] : "";
    if (!remotePath || typeof remotePath !== "string") {
      return { error: "Space upload did not return a file path." };
    }
    return {
      fileData: {
        path: remotePath,
        url: `${baseUrl}/gradio_api/file=${remotePath}`,
        orig_name: origName,
        size: parsed.bytes.length,
        mime_type: parsed.mimeType,
        meta: { _type: "gradio.FileData" }
      }
    };
  } catch (err) {
    return { error: err?.message || "Image upload failed" };
  }
}
async function callGradioSpaceSse(baseUrl, endpoint, data, huggingFaceKey, timeoutMs = 55e3) {
  if (!isAllowedHfSpaceUrl(baseUrl)) {
    return { ok: false, error: "Disallowed Space host" };
  }
  const cleanEndpoint = endpoint.replace(/^\/+/, "");
  const executeSingle = /* @__PURE__ */ __name(async (useAuth) => {
    const headers = { "Content-Type": "application/json" };
    if (useAuth && huggingFaceKey && huggingFaceKey.startsWith("hf_")) {
      headers.Authorization = `Bearer ${huggingFaceKey}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const postRes = await fetch(`${baseUrl}/gradio_api/call/${cleanEndpoint}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data }),
        signal: controller.signal
      });
      if (!postRes.ok) {
        const bodyTxt = await postRes.text().catch(() => "");
        const msg = `HTTP ${postRes.status}: ${bodyTxt.slice(0, 160)}`;
        return { status: postRes.status, ok: false, error: msg, quotaExhausted: postRes.status === 429 || isQuotaErrorText(msg) };
      }
      const postJson = await postRes.json().catch(() => null);
      if (!postJson?.event_id) {
        return { status: 502, ok: false, error: "Missing event_id from Hugging Face Space" };
      }
      const sseRes = await fetch(`${baseUrl}/gradio_api/call/${cleanEndpoint}/${postJson.event_id}`, {
        headers: useAuth && huggingFaceKey && huggingFaceKey.startsWith("hf_") ? { Authorization: `Bearer ${huggingFaceKey}` } : void 0,
        signal: controller.signal
      });
      if (!sseRes.ok) {
        const bodyTxt = await sseRes.text().catch(() => "");
        const msg = `SSE HTTP ${sseRes.status}: ${bodyTxt.slice(0, 160)}`;
        return { status: sseRes.status, ok: false, error: msg, quotaExhausted: sseRes.status === 429 || isQuotaErrorText(msg) };
      }
      const sseText = await sseRes.text();
      let currentEvent = "";
      let completeData = null;
      let lastData = null;
      let errorMsg = "";
      for (const rawLine of sseText.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim().toLowerCase();
          continue;
        }
        if (!line.startsWith("data:")) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === "null") {
          if (currentEvent === "error" && !errorMsg) {
            errorMsg = "Hugging Face Space ZeroGPU quota or execution error";
          }
          continue;
        }
        try {
          const parsed = JSON.parse(payloadStr);
          if (currentEvent === "error") {
            errorMsg = typeof parsed?.error === "string" ? parsed.error : typeof parsed?.message === "string" ? parsed.message : "Hugging Face Space returned an error";
          } else if (Array.isArray(parsed)) {
            if (currentEvent === "complete") completeData = parsed;
            else lastData = parsed;
          }
        } catch {
          if (currentEvent === "error") errorMsg = payloadStr;
        }
      }
      const finalData = completeData || lastData;
      if (finalData && finalData.length > 0) {
        return { status: 200, ok: true, data: finalData };
      }
      const errOut = errorMsg || "Hugging Face Space returned empty output";
      return {
        status: 200,
        ok: false,
        error: errOut,
        quotaExhausted: isQuotaErrorText(errOut)
      };
    } catch (err) {
      const msg = err?.name === "AbortError" ? "Request timed out" : err?.message || "Space request failed";
      return { status: 500, ok: false, error: msg, quotaExhausted: isQuotaErrorText(msg) };
    } finally {
      clearTimeout(timer);
    }
  }, "executeSingle");
  const hasKey = Boolean(huggingFaceKey && huggingFaceKey.startsWith("hf_"));
  let attempt = await executeSingle(hasKey);
  if (hasKey && !attempt.ok && (attempt.status === 401 || attempt.status === 403)) {
    attempt = await executeSingle(false);
  }
  return attempt;
}
function findTextInGradioOutput(payload) {
  if (!payload) return "";
  if (typeof payload === "string") return payload.trim();
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = findTextInGradioOutput(item);
      if (found) return found;
    }
    return "";
  }
  if (typeof payload === "object") {
    for (const key of ["text", "content", "response", "caption", "value"]) {
      if (typeof payload[key] === "string" && payload[key].trim()) {
        return payload[key].trim();
      }
      if (Array.isArray(payload[key])) {
        const nested = findTextInGradioOutput(payload[key]);
        if (nested) return nested;
      }
    }
  }
  return "";
}
async function runHfRouterVision(imageDataUrl, prompt, modelId, huggingFaceKey) {
  if (!huggingFaceKey || !huggingFaceKey.startsWith("hf_")) return {};
  const visionCandidates = [
    modelId && modelId !== AUTO_MODEL_ID && !modelId.includes("huggingface-projects") && !modelId.includes("Florence") ? modelId : "Qwen/Qwen2.5-VL-72B-Instruct",
    "google/gemma-3-27b-it",
    "meta-llama/Llama-3.2-90B-Vision-Instruct"
  ];
  for (const candidate of Array.from(new Set(visionCandidates))) {
    try {
      const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${huggingFaceKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: candidate,
          messages: [
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: imageDataUrl } },
                { type: "text", text: prompt }
              ]
            }
          ],
          temperature: 0.15,
          max_tokens: 1400
        }),
        signal: AbortSignal.timeout(25e3)
      });
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      const text = String(json?.choices?.[0]?.message?.content || "").trim();
      if (text) return { text, modelUsed: `${candidate} (HF Router)` };
    } catch {
    }
  }
  return {};
}
function buildImageToTextPrompt(userPrompt, taskHint) {
  const cleaned = userPrompt.trim();
  if (cleaned) return cleaned;
  switch (taskHint) {
    case "ocr":
      return "Extract and transcribe all visible text, numbers, labels, signs, code, and tables in this image accurately, preserving structure and layout.";
    case "prompt_reverse":
      return "Write a precise, high-detail image generation prompt describing the exact subject, pose, composition, lighting, color palette, lens/style, and background of this image.";
    case "caption":
      return "Provide a clear, accurate caption summarizing what is shown in this image.";
    case "detailed":
    default:
      return "Describe this image thoroughly and accurately: identify the main subjects, actions, spatial arrangement, objects, lighting, colors, style, and any readable text without guessing details that are not visible.";
  }
}
async function runHuggingFaceImageToText(req) {
  if (!isValidImageDataUrl(req.imageDataUrl)) {
    return { success: false, error: "Please upload or select a valid image (PNG, JPEG, or WebP)." };
  }
  const hfKey = (req.huggingFaceKey || "").trim();
  const requestedModel = (req.model || AUTO_MODEL_ID).trim();
  const taskHint = req.taskHint || "detailed";
  const rawUserPrompt = String(req.prompt || "").trim().slice(0, 1500);
  const fullPrompt = buildImageToTextPrompt(rawUserPrompt, taskHint);
  const systemPrompt = "You are an accurate vision-language analyst. Only state what is directly observable in the image. Do not invent unseen text or details.";
  if (hfKey.startsWith("hf_")) {
    const routerRes = await runHfRouterVision(req.imageDataUrl, fullPrompt, requestedModel, hfKey);
    if (routerRes.text) {
      return { success: true, text: routerRes.text, modelUsed: routerRes.modelUsed };
    }
  }
  const allSpaces = [
    {
      modelId: "huggingface-projects/gemma-3-12b-it",
      baseUrl: "https://huggingface-projects-gemma-3-12b-it.hf.space",
      endpoint: "run",
      kind: "gemma3"
    },
    {
      modelId: "huggingface-projects/gemma-4-12b-it",
      baseUrl: "https://huggingface-projects-gemma-4-12b-it.hf.space",
      endpoint: "chat",
      kind: "gemma4"
    },
    {
      modelId: "huggingface-projects/gemma-4-31b-it",
      baseUrl: "https://huggingface-projects-gemma-4-31b-it.hf.space",
      endpoint: "chat",
      kind: "gemma4"
    },
    {
      modelId: "prithivMLmods/Florence-2-Image-Caption",
      baseUrl: "https://prithivmlmods-florence-2-image-caption.hf.space",
      endpoint: "describe_image",
      kind: "florence2"
    }
  ];
  let orderedSpaces = allSpaces;
  if (requestedModel && requestedModel !== AUTO_MODEL_ID) {
    const exact = allSpaces.find((s) => s.modelId.toLowerCase() === requestedModel.toLowerCase());
    if (exact) {
      orderedSpaces = [exact, ...allSpaces.filter((s) => s.modelId !== exact.modelId)];
    }
  } else if (taskHint === "caption" || taskHint === "detailed" && !rawUserPrompt) {
  }
  let sawQuota = false;
  let lastErr = "";
  let florenceCaption = "";
  for (const space of orderedSpaces) {
    if (sawQuota && space.kind !== "florence2") {
      continue;
    }
    const uploaded = await uploadImageToGradioSpace(space.baseUrl, req.imageDataUrl, hfKey, 15e3);
    if (!uploaded.fileData) {
      lastErr = uploaded.error || `Upload failed on ${space.modelId}`;
      continue;
    }
    let data;
    if (space.kind === "gemma3") {
      data = [{ text: fullPrompt, files: [uploaded.fileData] }, systemPrompt, 900];
    } else if (space.kind === "gemma4") {
      data = [fullPrompt, [uploaded.fileData], [], false, 1400, 320, systemPrompt, 0.2, 0.95, 64, 1];
    } else {
      data = [uploaded.fileData, "Florence-2-large"];
    }
    const timeoutMs = space.kind === "florence2" ? 5e4 : 35e3;
    const res = await callGradioSpaceSse(space.baseUrl, space.endpoint, data, hfKey, timeoutMs);
    if (res.ok && res.data) {
      const text = findTextInGradioOutput(res.data);
      if (text) {
        if (space.kind === "florence2") {
          florenceCaption = text;
          if (!rawUserPrompt || taskHint === "caption" || taskHint === "detailed" || taskHint === "prompt_reverse") {
            return {
              success: true,
              text,
              caption: text,
              quotaExhausted: sawQuota,
              modelUsed: space.modelId
            };
          }
          return {
            success: true,
            text: `**Visual Caption (${space.modelId}):**
${text}`,
            caption: text,
            quotaExhausted: sawQuota,
            modelUsed: space.modelId
          };
        }
        return {
          success: true,
          text,
          modelUsed: space.modelId
        };
      }
    }
    if (res.quotaExhausted) sawQuota = true;
    if (res.error) lastErr = res.error;
  }
  return {
    success: Boolean(florenceCaption),
    text: florenceCaption || void 0,
    caption: florenceCaption || void 0,
    quotaExhausted: sawQuota,
    error: lastErr || "Hugging Face vision models are temporarily busy."
  };
}
var MAX_IMAGE_BYTES, DATA_URL_REGEX;
var init_hfImageAssistant = __esm({
  "src/utils/hfImageAssistant.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_freeModelsCatalog();
    MAX_IMAGE_BYTES = 12 * 1024 * 1024;
    DATA_URL_REGEX = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i;
    __name(isValidImageDataUrl, "isValidImageDataUrl");
    __name(isAllowedHfSpaceUrl, "isAllowedHfSpaceUrl");
    __name(decodeBase64ToBytes, "decodeBase64ToBytes");
    __name(parseImageDataUrl, "parseImageDataUrl");
    __name(isQuotaErrorText, "isQuotaErrorText");
    __name(uploadImageToGradioSpace, "uploadImageToGradioSpace");
    __name(callGradioSpaceSse, "callGradioSpaceSse");
    __name(findTextInGradioOutput, "findTextInGradioOutput");
    __name(runHfRouterVision, "runHfRouterVision");
    __name(buildImageToTextPrompt, "buildImageToTextPrompt");
    __name(runHuggingFaceImageToText, "runHuggingFaceImageToText");
  }
});

// src/utils/openRouterEdgeHelper.ts
function cleanTokenValue(raw) {
  if (typeof raw !== "string") return "";
  let cleaned = raw.replace(/^["']|["']$/g, "").trim();
  if (/^bearer\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^bearer\s+/i, "").trim();
  }
  if (!cleaned || cleaned.includes("your_") || cleaned === "undefined" || cleaned === "null") {
    return "";
  }
  return cleaned;
}
function extractHuggingFaceKey(env2, requestKey) {
  const directCandidates = [
    env2?.HUGGINGFACE_ACCESS_TOKEN,
    env2?.HF_TOKEN,
    env2?.HUGGINGFACE_API_KEY,
    env2?.HUGGINGFACE_TOKEN,
    env2?.HF_ACCESS_TOKEN,
    env2?.VITE_HUGGINGFACE_ACCESS_TOKEN,
    typeof process !== "undefined" ? process.env?.HUGGINGFACE_ACCESS_TOKEN : void 0,
    typeof process !== "undefined" ? process.env?.HF_TOKEN : void 0,
    typeof process !== "undefined" ? process.env?.HUGGINGFACE_API_KEY : void 0,
    typeof process !== "undefined" ? process.env?.HUGGINGFACE_TOKEN : void 0,
    typeof process !== "undefined" ? process.env?.HF_ACCESS_TOKEN : void 0,
    typeof process !== "undefined" ? process.env?.VITE_HUGGINGFACE_ACCESS_TOKEN : void 0
  ];
  for (const raw of directCandidates) {
    const cleaned = cleanTokenValue(raw);
    if (cleaned) return cleaned;
  }
  const scanObject = /* @__PURE__ */ __name((obj) => {
    if (!obj || typeof obj !== "object") return "";
    for (const [k, v] of Object.entries(obj)) {
      const cleaned = cleanTokenValue(v);
      if (!cleaned) continue;
      if (cleaned.startsWith("hf_")) return cleaned;
      const upperKey = k.toUpperCase();
      if ((upperKey.includes("HUGGING") || upperKey.startsWith("HF_")) && cleaned.length > 8) {
        return cleaned;
      }
    }
    return "";
  }, "scanObject");
  const fromEnvScan = scanObject(env2);
  if (fromEnvScan) return fromEnvScan;
  try {
    if (typeof process !== "undefined" && process.env) {
      const fromProcScan = scanObject(process.env);
      if (fromProcScan) return fromProcScan;
    }
  } catch {
  }
  const cleanedReq = cleanTokenValue(requestKey);
  if (cleanedReq) return cleanedReq;
  return "";
}
function shouldSearchWeb(prompt, searchMode) {
  if (searchMode === "off") return false;
  if (searchMode === "always") return true;
  const trimmed = (prompt || "").trim().toLowerCase();
  if (!trimmed) return false;
  const greetings = /^(?:hi+|hello+|hey+|yo+|sup|ok(?:ay)?|thanks?(?: you)?|ty|np|bye|gn|gm)[!?. ]*$/i;
  if (greetings.test(trimmed)) return false;
  const p = trimmed;
  const searchTriggers = [
    "who",
    "what",
    "when",
    "where",
    "why",
    "how",
    "latest",
    "current",
    "news",
    "score",
    "winner",
    "weather",
    "price",
    "release",
    "champion",
    "today",
    "yesterday",
    "update",
    "stats",
    "movie",
    "film",
    "search",
    "google",
    "look up",
    "find",
    "history",
    "record",
    "define",
    "meaning",
    "2024",
    "2025",
    "2026",
    "recent",
    "now",
    "explain",
    "compare"
  ];
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount >= 3 || trimmed.includes("?") || searchTriggers.some((t) => p.includes(t));
}
function decodeHtmlEntities2(str) {
  return String(str || "").replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
function decodeBingTrackingUrl(rawUrl) {
  try {
    if (rawUrl.includes("bing.com/ck/a")) {
      const u = new URL(rawUrl);
      const uParam = u.searchParams.get("u") || "";
      if (uParam.startsWith("a1")) {
        const b64 = uParam.slice(2).replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - b64.length % 4) % 4);
        const decoded = typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf8");
        if (decoded.startsWith("http://") || decoded.startsWith("https://")) {
          return decoded;
        }
      }
    }
  } catch {
  }
  return rawUrl;
}
function decodeDuckDuckGoUrl(rawUrl) {
  try {
    if (rawUrl.includes("duckduckgo.com/l/?") || rawUrl.startsWith("//duckduckgo.com/l/?")) {
      const full = rawUrl.startsWith("//") ? `https:${rawUrl}` : rawUrl;
      const u = new URL(full);
      const uddg = u.searchParams.get("uddg");
      if (uddg && /^https?:\/\//i.test(uddg)) return uddg;
    }
  } catch {
  }
  return rawUrl;
}
function buildSearchQuery(prompt) {
  const cleaned = (prompt || "").replace(/^(please|can you|could you|tell me|explain|what is|who is|search for|look up)\s+/i, "").replace(/[?.,!]+$/, "").trim();
  return (cleaned || prompt || "").slice(0, 140).trim();
}
async function readWebPageExcerpt(url) {
  try {
    if (!/^https?:\/\//i.test(url)) return "";
    if (/\.(pdf|zip|png|jpg|jpeg|gif|webp|mp4|mp3)$/i.test(url)) return "";
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"
      },
      signal: AbortSignal.timeout(2600)
    });
    if (!res.ok) return "";
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("text/html") && !ct.includes("text/plain")) return "";
    const html = (await res.text()).slice(0, 9e4);
    const stripped = html.replace(/<(script|style|noscript|svg|nav|header|footer|aside)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
    const cleanText = decodeHtmlEntities2(stripped);
    if (cleanText.length < 120) return "";
    return cleanText.slice(0, 900);
  } catch {
    return "";
  }
}
async function searchWebEdge(query) {
  const results = [];
  const cleanQ = buildSearchQuery(query);
  if (!cleanQ) return results;
  const addResult = /* @__PURE__ */ __name((item) => {
    if (!item.url || !item.snippet) return;
    if (results.some((r) => r.url === item.url)) return;
    results.push(item);
  }, "addResult");
  const bingPromise = (async () => {
    const bingItems2 = [];
    try {
      const res = await fetch(
        `https://www.bing.com/search?q=${encodeURIComponent(cleanQ)}&setlang=en-US&cc=US&adlt=off`,
        {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9"
          },
          signal: AbortSignal.timeout(4e3)
        }
      );
      if (res.ok) {
        const html = await res.text();
        const blockRegex = /<li[^>]+class="[^"]*\bb_algo\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
        let m;
        while ((m = blockRegex.exec(html)) !== null && bingItems2.length < 6) {
          const block = m[1];
          const linkMatch = block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
          if (!linkMatch) continue;
          const url = decodeBingTrackingUrl(decodeHtmlEntities2(linkMatch[1]));
          const title2 = decodeHtmlEntities2(linkMatch[2]);
          const snippetMatch = block.match(/<div[^>]+class="[^"]*\bb_caption\b[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i) || block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
          const snippet = snippetMatch ? decodeHtmlEntities2(snippetMatch[1]) : title2;
          if (url && /^https?:\/\//i.test(url) && snippet) {
            bingItems2.push({ url, title: title2 || "Web", snippet });
          }
        }
      }
    } catch {
    }
    return bingItems2;
  })();
  const ddgHtmlPromise = (async () => {
    const items = [];
    try {
      const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        },
        signal: AbortSignal.timeout(4e3)
      });
      if (res.ok) {
        const html = await res.text();
        const resultBlocks = html.split(/class="result\s+results_links/i).slice(1, 7);
        for (const block of resultBlocks) {
          const linkMatch = block.match(/class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
          if (!linkMatch) continue;
          const url = decodeDuckDuckGoUrl(decodeHtmlEntities2(linkMatch[1]));
          const title2 = decodeHtmlEntities2(linkMatch[2]);
          const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
          const snippet = snippetMatch ? decodeHtmlEntities2(snippetMatch[1]) : title2;
          if (url && /^https?:\/\//i.test(url) && snippet) {
            items.push({ url, title: title2 || "DuckDuckGo", snippet });
          }
        }
      }
    } catch {
    }
    return items;
  })();
  const ddgInstantPromise = (async () => {
    const instantItems2 = [];
    try {
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`,
        {
          headers: { "User-Agent": "FrostHubAI/1.0" },
          signal: AbortSignal.timeout(2800)
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.AbstractText && data?.AbstractURL) {
          instantItems2.push({
            url: String(data.AbstractURL),
            title: String(data.Heading || data.AbstractSource || "Instant Answer"),
            snippet: decodeHtmlEntities2(String(data.AbstractText))
          });
        }
        const topics = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
        for (const t of topics) {
          if (instantItems2.length >= 2) break;
          if (t?.Text && t?.FirstURL) {
            instantItems2.push({
              url: String(t.FirstURL),
              title: String(t.Text).split(" - ")[0].slice(0, 60) || "DuckDuckGo",
              snippet: decodeHtmlEntities2(String(t.Text))
            });
          }
        }
      }
    } catch {
    }
    return instantItems2;
  })();
  const wikiPromise = (async () => {
    const wikiItems2 = [];
    try {
      const wikiRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&utf8=&format=json`,
        {
          headers: { "User-Agent": "FrostHubAI/1.0" },
          signal: AbortSignal.timeout(3200)
        }
      );
      if (wikiRes.ok) {
        const data = await wikiRes.json();
        const hits = data?.query?.search || [];
        const topTitle = hits[0]?.title ? String(hits[0].title) : "";
        let topExtract = "";
        if (topTitle) {
          try {
            const extRes = await fetch(
              `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(topTitle)}&format=json`,
              { headers: { "User-Agent": "FrostHubAI/1.0" }, signal: AbortSignal.timeout(2500) }
            );
            if (extRes.ok) {
              const extData = await extRes.json();
              const pages = extData?.query?.pages || {};
              const firstPage = Object.values(pages)[0];
              if (firstPage?.extract) {
                topExtract = String(firstPage.extract).slice(0, 900);
              }
            }
          } catch {
          }
        }
        for (let i = 0; i < Math.min(3, hits.length); i++) {
          const hit = hits[i];
          const snippet = decodeHtmlEntities2(String(hit.snippet || ""));
          if (snippet) {
            wikiItems2.push({
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(hit.title || "").replace(/\s+/g, "_"))}`,
              title: String(hit.title || "Wikipedia"),
              snippet,
              excerpt: i === 0 && topExtract ? topExtract : void 0
            });
          }
        }
      }
    } catch {
    }
    return wikiItems2;
  })();
  const [instantItems, ddgHtmlItems, bingItems, wikiItems] = await Promise.all([
    ddgInstantPromise,
    ddgHtmlPromise,
    bingPromise,
    wikiPromise
  ]);
  for (const item of instantItems) addResult(item);
  for (const item of ddgHtmlItems) {
    if (results.length >= 8) break;
    addResult(item);
  }
  for (const item of bingItems) {
    if (results.length >= 8) break;
    addResult(item);
  }
  for (const item of wikiItems) {
    if (results.length >= 8) break;
    addResult(item);
  }
  const pageCandidates = results.filter((r) => !r.excerpt && !r.url.includes("wikipedia.org")).slice(0, 2);
  if (pageCandidates.length > 0) {
    await Promise.all(
      pageCandidates.map(async (item) => {
        const excerpt = await readWebPageExcerpt(item.url);
        if (excerpt) item.excerpt = excerpt;
      })
    );
  }
  return results;
}
function extractGradioText(payload) {
  if (typeof payload === "string") return payload.trim();
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const nested = extractGradioText(item);
      if (nested) return nested;
    }
    return "";
  }
  if (payload && typeof payload === "object") {
    if (typeof payload.text === "string" && payload.text.trim()) return payload.text.trim();
    if (typeof payload.content === "string" && payload.content.trim()) return payload.content.trim();
    if (typeof payload.response === "string" && payload.response.trim()) return payload.response.trim();
    if (Array.isArray(payload.value)) return extractGradioText(payload.value);
    if (typeof payload.value === "string" && payload.value.trim()) return payload.value.trim();
  }
  return "";
}
function splitThinkingAndReply(rawText) {
  const raw = String(rawText || "").trim();
  if (!raw) return { thinking: "", reply: "" };
  const thinkingParts = [];
  let cleanedReply = raw;
  const closedRegex = /<(?:think|thought|reasoning)>([\s\S]*?)<\/(?:think|thought|reasoning)>/gi;
  cleanedReply = cleanedReply.replace(closedRegex, (_full, inner) => {
    const trimmed = String(inner || "").trim();
    if (trimmed) thinkingParts.push(trimmed);
    return "";
  });
  const openMatch = cleanedReply.match(/<(?:think|thought|reasoning)>([\s\S]*)$/i);
  if (openMatch) {
    const inner = String(openMatch[1] || "").trim();
    const before = cleanedReply.slice(0, openMatch.index).trim();
    if (before || !inner.includes("\n\n")) {
      if (inner) thinkingParts.push(inner);
      cleanedReply = before;
    } else {
      const parts = inner.split(/\n{2,}/);
      thinkingParts.push(parts[0].trim());
      cleanedReply = parts.slice(1).join("\n\n").trim();
    }
  }
  cleanedReply = cleanedReply.replace(/<\/?(?:think|thought|reasoning)>/gi, "").trim();
  if (thinkingParts.length > 0) {
    return {
      thinking: thinkingParts.join("\n\n"),
      reply: cleanedReply
    };
  }
  const structuredMatch = raw.match(
    /^(?:Thinking Process|Reasoning|Thought):\s*([\s\S]*?)(?:\n+(?:Final Answer|Answer):\s*([\s\S]*))$/i
  );
  if (structuredMatch) {
    return {
      thinking: structuredMatch[1].trim(),
      reply: structuredMatch[2].trim()
    };
  }
  return { thinking: "", reply: raw };
}
function formatGemma2Prompt(systemInstruction, history, prompt, reasoning) {
  const sections = [];
  if (systemInstruction.trim()) {
    sections.push(`Instructions:
${systemInstruction.trim()}`);
  }
  if (Array.isArray(history) && history.length > 0) {
    const historyLines = history.slice(-6).filter((m) => m?.role && m?.text).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.text).trim()}`);
    if (historyLines.length > 0) {
      sections.push(`Recent Conversation:
${historyLines.join("\n")}`);
    }
  }
  sections.push(`User Request:
${prompt.trim()}`);
  sections.push(
    reasoning ? "Think step-by-step inside <think>...</think> tags first, then write your clear final response after </think>:" : "Answer directly and clearly:"
  );
  return sections.join("\n\n");
}
async function callFreeHuggingFaceSpace(spec, params) {
  const {
    prompt,
    systemInstruction,
    history,
    huggingFaceKey,
    reasoning = false,
    maxTokens = 1024,
    temperature = 0.3,
    timeoutMs = 18e3,
    onThinkingChunk,
    onReplyChunk
  } = params;
  let dataPayload;
  if (spec.kind === "gemma2") {
    const combinedPrompt = formatGemma2Prompt(systemInstruction, history, prompt, reasoning);
    dataPayload = [combinedPrompt, Math.min(2048, Math.max(256, maxTokens)), Math.max(0.1, temperature), 0.9, 50, 1.1];
  } else if (spec.kind === "llama2") {
    const historyBlock = Array.isArray(history) && history.length > 0 ? `Conversation Context:
${history.slice(-6).filter((m) => m?.role && m?.text).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.text)}`).join("\n")}

` : "";
    dataPayload = [
      `${historyBlock}${prompt}`,
      systemInstruction,
      Math.min(2048, Math.max(256, maxTokens)),
      Math.max(0.1, temperature),
      0.9,
      50,
      1.1
    ];
  } else if (spec.kind === "gemma4") {
    const gradioHistory = (history || []).slice(-6).filter((m) => m?.role && m?.text).map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: String(m.text)
    }));
    dataPayload = [
      prompt,
      [],
      gradioHistory,
      Boolean(reasoning),
      Math.min(2e3, Math.max(256, maxTokens)),
      280,
      systemInstruction,
      Math.max(0.1, temperature),
      0.95,
      64,
      1
    ];
  } else {
    const historyBlock = Array.isArray(history) && history.length > 0 ? `Conversation Context:
${history.slice(-6).filter((m) => m?.role && m?.text).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.text)}`).join("\n")}

` : "";
    dataPayload = [
      { text: `${historyBlock}${prompt}`, files: [] },
      systemInstruction,
      Math.min(2e3, Math.max(256, maxTokens))
    ];
  }
  const runAttempt = /* @__PURE__ */ __name(async (useAuth) => {
    const headers = { "Content-Type": "application/json" };
    if (useAuth && huggingFaceKey && huggingFaceKey.startsWith("hf_")) {
      headers.Authorization = `Bearer ${huggingFaceKey}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const postRes = await fetch(`${spec.baseUrl}/gradio_api/call/${spec.endpoint}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: dataPayload }),
        signal: controller.signal
      });
      if (!postRes.ok) {
        const errBody = await postRes.text().catch(() => "");
        return { status: postRes.status, error: `HTTP ${postRes.status}: ${errBody.slice(0, 120)}` };
      }
      const callJson = await postRes.json().catch(() => null);
      if (!callJson?.event_id) {
        return { status: 502, error: "Missing event_id from Hugging Face Space" };
      }
      const sseRes = await fetch(`${spec.baseUrl}/gradio_api/call/${spec.endpoint}/${callJson.event_id}`, {
        headers: useAuth && huggingFaceKey && huggingFaceKey.startsWith("hf_") ? { Authorization: `Bearer ${huggingFaceKey}` } : void 0,
        signal: controller.signal
      });
      if (!sseRes.ok) {
        const errBody = await sseRes.text().catch(() => "");
        return { status: sseRes.status, error: `SSE HTTP ${sseRes.status}: ${errBody.slice(0, 120)}` };
      }
      let lastCompleteText = "";
      let lastGeneratingText = "";
      let errorMsg = "";
      let currentEvent = "";
      let lastEmittedThinking = "";
      let lastEmittedReply = "";
      const processLine = /* @__PURE__ */ __name((rawLine) => {
        const line = rawLine.trim();
        if (!line) return;
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim().toLowerCase();
          return;
        }
        if (!line.startsWith("data:")) return;
        const rawData = line.slice(5).trim();
        if (!rawData || rawData === "null") return;
        try {
          const parsed = JSON.parse(rawData);
          if (currentEvent === "error") {
            errorMsg = typeof parsed?.error === "string" ? parsed.error : typeof parsed?.message === "string" ? parsed.message : "Hugging Face Space execution error";
            return;
          }
          const text = extractGradioText(parsed);
          if (text) {
            if (currentEvent === "complete") {
              lastCompleteText = text;
            } else {
              lastGeneratingText = text;
            }
            const split = splitThinkingAndReply(text);
            if (split.thinking && split.thinking !== lastEmittedThinking) {
              lastEmittedThinking = split.thinking;
              onThinkingChunk?.(split.thinking);
            }
            if (split.reply && split.reply !== lastEmittedReply) {
              lastEmittedReply = split.reply;
              onReplyChunk?.(split.reply);
            }
          }
        } catch {
          if (currentEvent === "error") errorMsg = rawData;
        }
      }, "processLine");
      if (sseRes.body) {
        const reader = sseRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";
          for (const l of lines) processLine(l);
        }
        if (buffer.trim()) processLine(buffer);
      } else {
        const fullText = await sseRes.text();
        for (const l of fullText.split(/\r?\n/)) processLine(l);
      }
      const rawOutput = lastCompleteText || lastGeneratingText;
      if (rawOutput) {
        const split = splitThinkingAndReply(rawOutput);
        return {
          status: 200,
          reply: split.reply || rawOutput,
          thinking: split.thinking || void 0,
          error: errorMsg || void 0
        };
      }
      return { status: 200, error: errorMsg || void 0 };
    } finally {
      clearTimeout(timer);
    }
  }, "runAttempt");
  try {
    const hasHfToken = Boolean(huggingFaceKey && huggingFaceKey.startsWith("hf_"));
    let attempt = await runAttempt(hasHfToken);
    if (hasHfToken && !attempt.reply && (attempt.status === 401 || attempt.status === 403)) {
      attempt = await runAttempt(false);
    }
    if (attempt.reply) return { reply: attempt.reply, thinking: attempt.thinking };
    return { error: attempt.error || "No text returned from Hugging Face Space" };
  } catch (err) {
    return { error: err?.message || "Hugging Face Space request failed" };
  }
}
async function callFreePollinations(messages, timeoutMs = 12e3) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(HUGGINGFACE_CHAT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai-fast",
        messages,
        temperature: 0.3,
        max_tokens: 1024
      }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const msg = data?.choices?.[0]?.message;
      const text = typeof msg?.content === "string" ? msg.content.trim() : "";
      const rawReasoning = typeof msg?.reasoning === "string" ? msg.reasoning.trim() : "";
      if (text) {
        const split = splitThinkingAndReply(text);
        return {
          reply: split.reply || text,
          thinking: split.thinking || rawReasoning || void 0
        };
      }
    }
    const errText = await res.text().catch(() => "");
    return { error: `openai-fast -> HTTP ${res.status}: ${errText.slice(0, 120)}` };
  } catch (err) {
    return { error: `openai-fast -> ${err?.message || "request failed"}` };
  }
}
function getOrderedFreeSpaces(requestedModel, reasoning) {
  const cleanReq = (requestedModel || "").trim().toLowerCase();
  if (cleanReq && cleanReq !== "auto") {
    const exact = FREE_HF_SPACES.find((s) => s.id.toLowerCase() === cleanReq);
    if (exact) {
      return [exact, ...FREE_HF_SPACES.filter((s) => s.id !== exact.id)];
    }
    if (cleanReq.includes("llama")) {
      const llamaFirst = FREE_HF_SPACES.filter((s) => s.kind === "llama2");
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== "llama2");
      return [...llamaFirst, ...rest];
    }
    if (cleanReq.includes("gemma-4")) {
      const g4 = FREE_HF_SPACES.filter((s) => s.kind === "gemma4");
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== "gemma4");
      return [...g4, ...rest];
    }
    if (cleanReq.includes("gemma-3")) {
      const g3 = FREE_HF_SPACES.filter((s) => s.kind === "gemma3_multimodal");
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== "gemma3_multimodal");
      return [...g3, ...rest];
    }
  }
  if (reasoning) {
    const preferredOrder = [
      "huggingface-projects/gemma-4-12b-it",
      "huggingface-projects/gemma-2-9b-it",
      "huggingface-projects/gemma-4-31b-it",
      "huggingface-projects/gemma-2-2b-it",
      "huggingface-projects/gemma-4-26b-a4b-it",
      "huggingface-projects/llama-2-13b-chat",
      "huggingface-projects/gemma-3-12b-it",
      "huggingface-projects/gemma-3n-E4B-it",
      "huggingface-projects/llama-2-7b-chat"
    ];
    return preferredOrder.map((id) => FREE_HF_SPACES.find((s) => s.id === id)).filter((s) => Boolean(s));
  }
  return FREE_HF_SPACES;
}
async function runHuggingFaceAssistantEdge(params) {
  const {
    huggingFaceKey,
    prompt,
    history,
    model: customModel,
    searchMode,
    reasoning = false,
    personality,
    onStep,
    onThinking,
    onToken
  } = params;
  const steps = [];
  const recordStep = /* @__PURE__ */ __name((id, title2, detail, icon, extra = {}) => {
    const stepObj = { id, title: title2, detail, icon, timestamp: Date.now(), ...extra };
    const existingIdx = steps.findIndex((s) => s.id === id);
    if (existingIdx >= 0) {
      steps[existingIdx] = stepObj;
    } else {
      steps.push(stepObj);
    }
    onStep?.(stepObj);
  }, "recordStep");
  let searchResults = [];
  if (shouldSearchWeb(prompt, searchMode)) {
    const searchQuery = buildSearchQuery(prompt);
    recordStep(
      "searching",
      "Searching the Web",
      `Querying Bing, DuckDuckGo, and Wikipedia for "${searchQuery}"...`,
      "search",
      { query: searchQuery }
    );
    searchResults = await searchWebEdge(prompt);
    if (searchResults.length > 0) {
      const readPagesCount = searchResults.filter((s) => Boolean(s.excerpt)).length;
      const sourceNames = searchResults.slice(0, 5).map((s) => {
        try {
          return new URL(s.url).hostname.replace(/^www\./, "");
        } catch {
          return s.title;
        }
      }).join(", ");
      recordStep(
        "reading",
        "Reading Live Sources",
        `Collected ${searchResults.length} web results${readPagesCount > 0 ? ` and extracted ${readPagesCount} full page excerpts` : ""} (${sourceNames}).`,
        "globe",
        { sources: searchResults.map((s) => ({ title: s.title, url: s.url })) }
      );
    } else {
      recordStep("reading", "Direct Knowledge", "No web hits matched; answering from model knowledge.", "cpu");
    }
  }
  const cleanRequested = (customModel || "").trim();
  const isReasoningModel = reasoning || /r1|qwq|think|reason|gemma-4|qwen3/i.test(cleanRequested);
  const orderedSpaces = getOrderedFreeSpaces(cleanRequested, isReasoningModel);
  const selectedLabel = cleanRequested && cleanRequested !== "auto" ? cleanRequested : "Auto (Best Free)";
  recordStep(
    "synthesizing",
    isReasoningModel ? "Reasoning & Synthesizing" : "Generating Answer",
    `Selected ${selectedLabel} via free Hugging Face runner (${orderedSpaces[0]?.id || "auto"})...`,
    "sparkles"
  );
  let baseSystemInstruction = buildAISystemInstruction(personality);
  if (isReasoningModel) {
    baseSystemInstruction += " When solving the request, FIRST output your genuine step-by-step reasoning inside <think>...</think> tags (breaking down the question, checking facts from web sources if provided, and verifying your logic), then give a clear, accurate final response after </think>.";
  }
  let searchContext = "";
  if (searchResults.length > 0) {
    searchContext = `

[Live Web Search Context for "${prompt}"]:
` + searchResults.map((r, i) => {
      const body = r.excerpt ? `${r.snippet} | Page Excerpt: ${r.excerpt}` : r.snippet;
      return `[Source ${i + 1}] (${r.title} - ${r.url}): ${body}`;
    }).join("\n") + `
Use the live web facts above accurately and concisely.`;
  }
  const fullSystemInstruction = baseSystemInstruction + searchContext;
  let replyText = "";
  let thinkingText = "";
  let modelUsed = "";
  const errors = [];
  if (cleanRequested.toLowerCase() !== "openai-fast") {
    for (const space of orderedSpaces) {
      if (space.kind === "gemma4" && (!huggingFaceKey || !huggingFaceKey.startsWith("hf_"))) {
        continue;
      }
      const res = await callFreeHuggingFaceSpace(space, {
        prompt,
        systemInstruction: fullSystemInstruction,
        history,
        huggingFaceKey,
        reasoning: isReasoningModel,
        maxTokens: isReasoningModel ? 1400 : 1024,
        temperature: isReasoningModel ? 0.25 : 0.3,
        timeoutMs: 18e3,
        onThinkingChunk: /* @__PURE__ */ __name((chunk) => {
          thinkingText = chunk;
          onThinking?.(chunk);
        }, "onThinkingChunk"),
        onReplyChunk: /* @__PURE__ */ __name((partial) => {
          onToken?.(partial);
        }, "onReplyChunk")
      });
      if (res.reply) {
        replyText = res.reply;
        if (res.thinking) thinkingText = res.thinking;
        modelUsed = cleanRequested && cleanRequested !== "auto" ? `${cleanRequested} (${space.id})` : space.id;
        break;
      }
      if (res.error) {
        errors.push(`${space.id} -> ${res.error}`);
      }
    }
  }
  if (!replyText) {
    const chatMessages = [
      { role: "system", content: fullSystemInstruction }
    ];
    if (Array.isArray(history) && history.length > 0) {
      for (const msg of history) {
        if (msg?.role && msg?.text) {
          chatMessages.push({
            role: msg.role === "user" ? "user" : "assistant",
            content: String(msg.text)
          });
        }
      }
    }
    chatMessages.push({ role: "user", content: prompt });
    const freeFallback = await callFreePollinations(chatMessages);
    if (freeFallback.reply) {
      replyText = freeFallback.reply;
      if (freeFallback.thinking) thinkingText = freeFallback.thinking;
      modelUsed = "openai-fast";
    } else if (freeFallback.error) {
      errors.push(freeFallback.error);
    }
  }
  if (thinkingText) {
    recordStep("reasoning", "Model Thinking", thinkingText, "brain", { isRealThinking: true });
  }
  return {
    reply: replyText,
    thinking: thinkingText || void 0,
    modelUsed: modelUsed || orderedSpaces[0]?.id,
    sources: searchResults.map((s) => ({ title: s.title, url: s.url })),
    steps,
    errorDetail: replyText ? void 0 : errors[0] || "Free AI models are temporarily busy. Please try again."
  };
}
async function runHuggingFaceFileAnalysis(params) {
  const huggingFaceKey = params.huggingFaceKey || params.openRouterKey || params.openRouterApiKey || "";
  const { payload } = params;
  const prompt = (payload.prompt || "").trim();
  const fileName = (payload.fileName || "").trim() || "uploaded-file";
  const mimeType = (payload.mimeType || "").trim().toLowerCase() || "application/octet-stream";
  const sizeLabel = payload.sizeFormatted || (payload.sizeBytes ? `${(payload.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : "unknown size");
  const kind = payload.kind || (mimeType.startsWith("image/") ? "image" : "file");
  const contextLines = [
    `Uploaded File: "${fileName}"`,
    `Kind: ${kind}`,
    `MIME Type: ${mimeType}`,
    `Size: ${sizeLabel}`,
    payload.binarySummary ? `
File Metadata & Inspection:
${payload.binarySummary}` : "",
    payload.extractedText ? `
Extracted File Content / Structure:
${payload.extractedText.slice(0, 6e4)}` : ""
  ].filter(Boolean).join("\n");
  const defaultQuestion = `Analyze and explain this uploaded file ("${fileName}").`;
  const textInstruction = `${contextLines}

User Question: ${prompt || defaultQuestion}`;
  let systemInstruction = `${buildAISystemInstruction()} You are inspecting an uploaded file for the user. Answer directly and accurately.`;
  if (payload.reasoning) {
    systemInstruction += " First write your step-by-step file inspection reasoning inside <think>...</think> tags, then write your final answer after </think>.";
  }
  const candidateImageUrl = [payload.imageDataUrl, ...payload.previewImageUrls || []].find(
    (u) => isValidImageDataUrl(u)
  );
  if (candidateImageUrl) {
    const visionResult = await runHuggingFaceImageToText({
      imageDataUrl: candidateImageUrl,
      prompt: prompt || (kind === "video" ? `Analyze this frame from video "${fileName}".` : ""),
      taskHint: prompt ? "qa" : "detailed",
      model: payload.model,
      huggingFaceKey
    });
    if (visionResult.success && visionResult.text) {
      return {
        reply: visionResult.text,
        modelUsed: visionResult.modelUsed || "gemma-3-12b-it"
      };
    }
  }
  const orderedSpaces = getOrderedFreeSpaces(payload.model, Boolean(payload.reasoning));
  const errors = [];
  for (const space of orderedSpaces) {
    if (space.kind === "gemma4" && (!huggingFaceKey || !huggingFaceKey.startsWith("hf_"))) {
      continue;
    }
    const res = await callFreeHuggingFaceSpace(space, {
      prompt: textInstruction,
      systemInstruction,
      history: payload.history,
      huggingFaceKey,
      reasoning: Boolean(payload.reasoning),
      maxTokens: 1400,
      temperature: 0.25,
      timeoutMs: 2e4
    });
    if (res.reply) {
      return { reply: res.reply, thinking: res.thinking, modelUsed: space.id };
    }
    if (res.error) {
      errors.push(`${space.id} -> ${res.error}`);
    }
  }
  const chatMessages = [
    { role: "system", content: systemInstruction }
  ];
  if (Array.isArray(payload.history) && payload.history.length > 0) {
    for (const msg of payload.history.slice(-8)) {
      if (msg?.role && msg?.text) {
        chatMessages.push({
          role: msg.role === "user" ? "user" : "assistant",
          content: String(msg.text)
        });
      }
    }
  }
  chatMessages.push({ role: "user", content: textInstruction });
  const freeFallback = await callFreePollinations(chatMessages, 15e3);
  if (freeFallback.reply) {
    return { reply: freeFallback.reply, thinking: freeFallback.thinking, modelUsed: "openai-fast" };
  }
  if (freeFallback.error) {
    errors.push(freeFallback.error);
  }
  return { reply: "", errorDetail: errors[0] || "Free AI file analysis could not generate a response." };
}
var HUGGINGFACE_CHAT_URL, FALLBACK_HUGGINGFACE_MODELS, FREE_HF_SPACES;
var init_openRouterEdgeHelper = __esm({
  "src/utils/openRouterEdgeHelper.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_aiPersonalities();
    init_freeModelsCatalog();
    init_hfImageAssistant();
    HUGGINGFACE_CHAT_URL = "https://text.pollinations.ai/openai";
    FALLBACK_HUGGINGFACE_MODELS = CURATED_FREE_MODELS;
    __name(cleanTokenValue, "cleanTokenValue");
    __name(extractHuggingFaceKey, "extractHuggingFaceKey");
    __name(shouldSearchWeb, "shouldSearchWeb");
    __name(decodeHtmlEntities2, "decodeHtmlEntities");
    __name(decodeBingTrackingUrl, "decodeBingTrackingUrl");
    __name(decodeDuckDuckGoUrl, "decodeDuckDuckGoUrl");
    __name(buildSearchQuery, "buildSearchQuery");
    __name(readWebPageExcerpt, "readWebPageExcerpt");
    __name(searchWebEdge, "searchWebEdge");
    FREE_HF_SPACES = [
      {
        id: "huggingface-projects/gemma-2-9b-it",
        baseUrl: "https://huggingface-projects-gemma-2-9b-it.hf.space",
        endpoint: "generate",
        kind: "gemma2"
      },
      {
        id: "huggingface-projects/gemma-2-2b-it",
        baseUrl: "https://huggingface-projects-gemma-2-2b-it.hf.space",
        endpoint: "generate",
        kind: "gemma2"
      },
      {
        id: "huggingface-projects/gemma-4-12b-it",
        baseUrl: "https://huggingface-projects-gemma-4-12b-it.hf.space",
        endpoint: "chat",
        kind: "gemma4"
      },
      {
        id: "huggingface-projects/gemma-4-31b-it",
        baseUrl: "https://huggingface-projects-gemma-4-31b-it.hf.space",
        endpoint: "chat",
        kind: "gemma4"
      },
      {
        id: "huggingface-projects/gemma-4-26b-a4b-it",
        baseUrl: "https://huggingface-projects-gemma-4-26b-a4b-it.hf.space",
        endpoint: "chat",
        kind: "gemma4"
      },
      {
        id: "huggingface-projects/gemma-3-12b-it",
        baseUrl: "https://huggingface-projects-gemma-3-12b-it.hf.space",
        endpoint: "run",
        kind: "gemma3_multimodal"
      },
      {
        id: "huggingface-projects/gemma-3n-E4B-it",
        baseUrl: "https://huggingface-projects-gemma-3n-e4b-it.hf.space",
        endpoint: "generate",
        kind: "gemma3_multimodal"
      },
      {
        id: "huggingface-projects/llama-2-13b-chat",
        baseUrl: "https://huggingface-projects-llama-2-13b-chat.hf.space",
        endpoint: "generate",
        kind: "llama2"
      },
      {
        id: "huggingface-projects/llama-2-7b-chat",
        baseUrl: "https://huggingface-projects-llama-2-7b-chat.hf.space",
        endpoint: "generate",
        kind: "llama2"
      }
    ];
    __name(extractGradioText, "extractGradioText");
    __name(splitThinkingAndReply, "splitThinkingAndReply");
    __name(formatGemma2Prompt, "formatGemma2Prompt");
    __name(callFreeHuggingFaceSpace, "callFreeHuggingFaceSpace");
    __name(callFreePollinations, "callFreePollinations");
    __name(getOrderedFreeSpaces, "getOrderedFreeSpaces");
    __name(runHuggingFaceAssistantEdge, "runHuggingFaceAssistantEdge");
    __name(runHuggingFaceFileAnalysis, "runHuggingFaceFileAnalysis");
  }
});

// functions/api/ai/models.ts
var models_exports = {};
__export(models_exports, {
  onRequest: () => onRequest21
});
async function onRequest21(context) {
  const { request, env: env2 } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS7 });
  }
  const url = new URL(request.url);
  const hfKey = extractHuggingFaceKey(env2, url.searchParams.get("apiKey") || void 0);
  const models = await getAllFreeModels().catch(() => FALLBACK_HUGGINGFACE_MODELS);
  return new Response(
    JSON.stringify({
      success: true,
      hasKey: true,
      hasToken: Boolean(hfKey),
      freeForever: true,
      count: models.length,
      models,
      source: "free-forever-huggingface"
    }),
    { status: 200, headers: { ...CORS_HEADERS7, "Content-Type": "application/json" } }
  );
}
var CORS_HEADERS7;
var init_models = __esm({
  "functions/api/ai/models.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_openRouterEdgeHelper();
    CORS_HEADERS7 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    __name(onRequest21, "onRequest");
  }
});

// functions/api/ai/assistant/vision.ts
var vision_exports = {};
__export(vision_exports, {
  onRequest: () => onRequest22
});
function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS8, "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
async function onRequest22(context) {
  const { request, env: env2 = {} } = context;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS8 });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const body = await request.json().catch(() => ({}));
    const hasFileContent = Boolean(
      body.imageDataUrl || Array.isArray(body.previewImageUrls) && body.previewImageUrls.length > 0 || body.fileDataUrl || body.extractedText || body.binarySummary || body.fileName
    );
    if (!hasFileContent && !body.prompt?.trim()) {
      return jsonResponse({ error: "Attach a file or provide a prompt to analyze." }, 400);
    }
    const hfKey = extractHuggingFaceKey(env2, body.huggingFaceApiKey || body.openRouterApiKey);
    const result = await runHuggingFaceFileAnalysis({
      huggingFaceKey: hfKey,
      payload: body
    });
    if (!result.reply) {
      return jsonResponse(
        { error: result.errorDetail || "Free AI could not analyze this file. Please try again." },
        502
      );
    }
    return jsonResponse({ success: true, reply: result.reply, modelUsed: result.modelUsed }, 200);
  } catch (error) {
    return jsonResponse({ error: error?.message || "File analysis failed." }, 500);
  }
}
var CORS_HEADERS8;
var init_vision = __esm({
  "functions/api/ai/assistant/vision.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_openRouterEdgeHelper();
    CORS_HEADERS8 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    __name(jsonResponse, "jsonResponse");
    __name(onRequest22, "onRequest");
  }
});

// functions/api/ai/assistant/stream.ts
var stream_exports = {};
__export(stream_exports, {
  onRequest: () => onRequest23
});
async function onRequest23(context) {
  const { request, env: env2 } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS9 });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS9, "Content-Type": "application/json" }
    });
  }
  const body = await request.json().catch(() => ({}));
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = /* @__PURE__ */ __name((event) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}

`));
        } catch {
        }
      }, "sendEvent");
      try {
        const prompt = body?.prompt;
        if (!prompt) {
          sendEvent({ type: "error", error: "Missing prompt" });
          controller.close();
          return;
        }
        const hfKey = extractHuggingFaceKey(env2, body.huggingFaceApiKey || body.openRouterApiKey);
        const result = await runHuggingFaceAssistantEdge({
          huggingFaceKey: hfKey,
          prompt,
          history: body.history,
          model: body.model,
          searchMode: body.searchMode,
          reasoning: Boolean(body.reasoning),
          onStep: /* @__PURE__ */ __name((step) => sendEvent({ type: "step", ...step }), "onStep"),
          onThinking: /* @__PURE__ */ __name((text) => sendEvent({ type: "thinking", text }), "onThinking"),
          onToken: /* @__PURE__ */ __name((text) => sendEvent({ type: "token", text }), "onToken")
        });
        if (!result.reply) {
          sendEvent({
            type: "error",
            error: result.errorDetail || "Free AI models are temporarily busy. Please try again."
          });
          controller.close();
          return;
        }
        sendEvent({
          type: "done",
          reply: result.reply,
          thinking: result.thinking,
          modelUsed: result.modelUsed,
          sources: result.sources,
          steps: result.steps
        });
      } catch (err) {
        sendEvent({ type: "error", error: err?.message || "Failed to stream response" });
      } finally {
        try {
          controller.close();
        } catch {
        }
      }
    }
  });
  return new Response(stream, {
    status: 200,
    headers: {
      ...CORS_HEADERS9,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    }
  });
}
var CORS_HEADERS9;
var init_stream = __esm({
  "functions/api/ai/assistant/stream.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_openRouterEdgeHelper();
    CORS_HEADERS9 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    __name(onRequest23, "onRequest");
  }
});

// functions/api/ai/assistant.ts
var assistant_exports = {};
__export(assistant_exports, {
  onRequest: () => onRequest24
});
async function onRequest24(context) {
  const { request, env: env2 } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS10 });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS10, "Content-Type": "application/json" }
    });
  }
  try {
    const body = await request.json().catch(() => ({}));
    const prompt = body?.prompt;
    if (!prompt) {
      return new Response(JSON.stringify({ error: "Missing prompt" }), {
        status: 400,
        headers: { ...CORS_HEADERS10, "Content-Type": "application/json" }
      });
    }
    const hfKey = extractHuggingFaceKey(env2, body.huggingFaceApiKey || body.openRouterApiKey);
    const result = await runHuggingFaceAssistantEdge({
      huggingFaceKey: hfKey,
      prompt,
      history: body.history,
      model: body.model,
      searchMode: body.searchMode,
      reasoning: Boolean(body.reasoning)
    });
    if (!result.reply) {
      return new Response(
        JSON.stringify({
          error: result.errorDetail || "Free AI models are temporarily busy. Please try again."
        }),
        { status: 502, headers: { ...CORS_HEADERS10, "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        reply: result.reply,
        thinking: result.thinking,
        modelUsed: result.modelUsed,
        sources: result.sources,
        steps: result.steps
      }),
      { status: 200, headers: { ...CORS_HEADERS10, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "AI Assistant error",
        message: err?.message || "Failed to generate response"
      }),
      { status: 500, headers: { ...CORS_HEADERS10, "Content-Type": "application/json" } }
    );
  }
}
var CORS_HEADERS10;
var init_assistant = __esm({
  "functions/api/ai/assistant.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_openRouterEdgeHelper();
    CORS_HEADERS10 = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };
    __name(onRequest24, "onRequest");
  }
});

// src/server/youtubeInnertubeEngine.ts
async function fetchPipedJson(path) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const resp = await fetch(`${instance}${path}`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(4e3)
      });
      const text = await resp.text();
      const trimmed = text.trim();
      if (trimmed.startsWith("<") || !resp.ok) continue;
      const json = JSON.parse(trimmed);
      if (json) return json;
    } catch {
    }
  }
  throw new Error("All Piped instances failed");
}
async function fetchPipedStreamDetails(videoId) {
  try {
    const data = await fetchPipedJson(`/streams/${videoId}`);
    const videoStreams = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
    const audioStreams = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
    const muxedBest = videoStreams.find((v) => v?.url && !v.videoOnly && /mp4/i.test(String(v.mimeType || v.format || ""))) || videoStreams.find((v) => v?.url && !v.videoOnly) || videoStreams.find((v) => v?.url) || null;
    const audioBest = audioStreams.find((a) => a?.url && /m4a|mp4/i.test(String(a.mimeType || a.format || ""))) || audioStreams.find((a) => a?.url) || null;
    const primaryUrl = muxedBest?.url || data?.hlsUrl || audioBest?.url || null;
    if (data && primaryUrl) {
      return {
        streamUrl: primaryUrl,
        hlsUrl: data.hlsUrl || null,
        audioUrl: audioBest?.url || void 0,
        audioMimeType: String(audioBest?.mimeType || "audio/mp4").split(";")[0].trim(),
        title: data.title || "YouTube Video",
        author: data.uploader || "Creator",
        lengthSeconds: Number(data.duration || 0),
        isLive: Boolean(data.isLiveStream),
        itag: muxedBest?.itag || 22,
        mimeType: String(muxedBest?.mimeType || "video/mp4").split(";")[0].trim(),
        width: muxedBest?.width || 1280,
        height: muxedBest?.height || 720,
        qualityLabel: muxedBest?.quality || "720p",
        clientUsed: "piped"
      };
    }
  } catch {
  }
  return null;
}
async function browseYouTubeHome(_category = "all", _continuation, _visitorData) {
  try {
    const data = await fetchPipedJson("/trending?region=US");
    const items = (Array.isArray(data) ? data : data.items || []).map((item) => {
      const id = (item.url || "").split("v=")[1] || item.videoId || item.id || "";
      return {
        id,
        title: item.title || "YouTube Video",
        author: item.uploaderName || item.uploader || "Creator",
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : void 0,
        duration: item.duration ? String(item.duration) : void 0
      };
    }).filter((i) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}
async function searchYouTubeVideos(query, filter = "videos", _continuation, _visitorData) {
  try {
    const filterParam = filter === "shorts" ? "videos" : filter;
    const data = await fetchPipedJson(`/search?q=${encodeURIComponent(query)}&filter=${filterParam}`);
    const items = (data.items || []).map((item) => {
      const id = (item.url || "").split("v=")[1] || item.videoId || item.id || "";
      return {
        id,
        title: item.title || "YouTube Video",
        author: item.uploaderName || item.uploader || "Creator",
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : void 0,
        duration: item.duration ? String(item.duration) : void 0
      };
    }).filter((i) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}
async function getYouTubeShortsFeed(_topic = "", _continuation, _visitorData) {
  try {
    const data = await fetchPipedJson("/trending?region=US");
    const items = (Array.isArray(data) ? data : data.items || []).filter((item) => {
      const dur = Number(item.duration || 0);
      return dur > 0 && dur <= 60;
    }).map((item) => {
      const id = (item.url || "").split("v=")[1] || item.videoId || item.id || "";
      return {
        id,
        title: item.title || "YouTube Short",
        author: item.uploaderName || item.uploader || "Creator",
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : void 0
      };
    }).filter((i) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}
async function getYouTubeWatchData(videoId, _continuation, _visitorData) {
  try {
    const data = await fetchPipedJson(`/streams/${videoId}`);
    return {
      title: data.title,
      author: data.uploader,
      description: data.description,
      relatedStreams: (data.relatedStreams || []).map((item) => ({
        id: (item.url || "").split("v=")[1] || item.videoId || "",
        title: item.title,
        author: item.uploaderName,
        thumbnail: item.thumbnail,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : void 0
      })).filter((i) => i.id)
    };
  } catch {
    return { title: "YouTube Video", author: "Creator", relatedStreams: [] };
  }
}
async function extractYouTubeStreamsFastDetailed(videoId, _poCtx, _refresh = false, decipherFallback, fetchFn, oauthCreds) {
  try {
    if (decipherFallback) {
      const fallbackStream = await decipherFallback(videoId, _poCtx, fetchFn, oauthCreds);
      if (fallbackStream) {
        return { success: true, stream: fallbackStream };
      }
    }
    const pipedData = await fetchPipedStreamDetails(videoId);
    if (pipedData?.streamUrl) {
      const streamObj = {
        videoId,
        clientUsed: "YOUTUBEI_PIPED",
        hlsUrl: pipedData.hlsUrl || null,
        muxedStreams: [{
          url: pipedData.streamUrl,
          proxiedUrl: `/api/yt-innertube/proxy?url=${encodeURIComponent(pipedData.streamUrl)}&c=mweb`,
          qualityLabel: pipedData.qualityLabel || "720p",
          height: pipedData.height || 720,
          width: pipedData.width || 1280,
          fps: 30,
          mimeType: pipedData.mimeType || "video/mp4",
          bitrate: 0,
          itag: pipedData.itag || 22,
          hasAudio: true,
          client: "mweb"
        }],
        adaptiveVideoStreams: [],
        bestAudioStream: pipedData.audioUrl ? {
          url: pipedData.audioUrl,
          proxiedUrl: `/api/yt-innertube/proxy?url=${encodeURIComponent(pipedData.audioUrl)}&c=mweb`,
          mimeType: pipedData.audioMimeType || "audio/mp4",
          itag: 140
        } : null,
        captions: [],
        videoDetails: {
          title: pipedData.title || "YouTube Video",
          author: pipedData.author || "",
          channelId: "",
          lengthSeconds: Number(pipedData.lengthSeconds || 0),
          viewCount: "0",
          isLive: pipedData.isLive,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          description: ""
        }
      };
      return { success: true, stream: streamObj };
    }
  } catch (err) {
    return { success: false, reason: String(err?.message || "Extraction failed") };
  }
  return { success: false, reason: "No playable streams found" };
}
async function proxyYouTubeMediaWeb(req) {
  const urlObj = new URL(req.url);
  const target = urlObj.searchParams.get("url");
  if (!target) return new Response("Missing URL", { status: 400 });
  const resp = await fetch(target, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      ...req.headers.get("range") ? { Range: req.headers.get("range") } : {}
    }
  });
  return new Response(resp.body, {
    status: resp.status,
    headers: resp.headers
  });
}
async function proxyYouTubeCaptionVtt(_url) {
  return "";
}
async function startYouTubeTvOAuth(_fetchFn) {
  return { device_code: "", user_code: "", verification_url: "", interval: 5 };
}
async function pollYouTubeTvOAuth(_creds, _fetchFn) {
  return { access_token: null };
}
var PIPED_INSTANCES;
var init_youtubeInnertubeEngine = __esm({
  "src/server/youtubeInnertubeEngine.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    PIPED_INSTANCES = [
      "https://pipedapi.kavin.rocks",
      "https://pipedapi.ducks.party",
      "https://api.piped.private.coffee",
      "https://pipedapi.adminforge.de"
    ];
    __name(fetchPipedJson, "fetchPipedJson");
    __name(fetchPipedStreamDetails, "fetchPipedStreamDetails");
    __name(browseYouTubeHome, "browseYouTubeHome");
    __name(searchYouTubeVideos, "searchYouTubeVideos");
    __name(getYouTubeShortsFeed, "getYouTubeShortsFeed");
    __name(getYouTubeWatchData, "getYouTubeWatchData");
    __name(extractYouTubeStreamsFastDetailed, "extractYouTubeStreamsFastDetailed");
    __name(proxyYouTubeMediaWeb, "proxyYouTubeMediaWeb");
    __name(proxyYouTubeCaptionVtt, "proxyYouTubeCaptionVtt");
    __name(startYouTubeTvOAuth, "startYouTubeTvOAuth");
    __name(pollYouTubeTvOAuth, "pollYouTubeTvOAuth");
  }
});

// functions/api/yt-browse.ts
var yt_browse_exports = {};
__export(yt_browse_exports, {
  onRequest: () => onRequest25
});
async function onRequest25(context) {
  try {
    const url = new URL(context.request.url);
    const q = url.searchParams.get("q")?.trim();
    const category = url.searchParams.get("category") || "all";
    const filter = url.searchParams.get("filter") || "videos";
    const continuation = url.searchParams.get("continuation");
    const vd = url.searchParams.get("vd") || void 0;
    const data = q ? await searchYouTubeVideos(q, filter, continuation, vd) : await browseYouTubeHome(category, continuation, vd);
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err?.message || "Browse failed") }), {
      status: 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*"
      }
    });
  }
}
var init_yt_browse = __esm({
  "functions/api/yt-browse.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_youtubeInnertubeEngine();
    __name(onRequest25, "onRequest");
  }
});

// functions/api/yt-stream.ts
var yt_stream_exports = {};
__export(yt_stream_exports, {
  onRequest: () => onRequest26
});
async function onRequest26(context) {
  try {
    const url = new URL(context.request.url);
    const videoId = (url.searchParams.get("v") || "").trim();
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return new Response(JSON.stringify({ error: "Invalid videoId" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }
    const audioOnly = url.searchParams.get("audio") === "1" || url.searchParams.get("audio") === "true";
    const refresh = url.searchParams.get("refresh") === "1" || url.searchParams.get("refresh") === "true";
    const titleHint = (url.searchParams.get("title") || "").trim();
    const artistHint = (url.searchParams.get("artist") || "").trim();
    const durationHint = url.searchParams.get("duration") ? Number(url.searchParams.get("duration")) : void 0;
    let targetUrl = null;
    let contentTypeHint = audioOnly ? "audio/mp4" : "video/mp4";
    if (audioOnly) {
      const pipedAudio = await resolvePipedAudioStream(videoId).catch(() => null);
      if (pipedAudio?.url && !/\.m3u8(\?|$)/i.test(pipedAudio.url)) {
        targetUrl = pipedAudio.url;
        contentTypeHint = pipedAudio.contentType || "audio/mp4";
      }
      if (!targetUrl && titleHint) {
        const directFallback = await resolveNonYoutubeFallbackAudio({
          title: titleHint,
          artist: artistHint,
          duration: durationHint
        }).catch(() => null);
        if (directFallback?.streamUrl && !directFallback.isHls) {
          if (directFallback.streamUrl.startsWith("/api/music/stream")) {
            const parsedProxy = new URL(directFallback.streamUrl, url.origin);
            const rawUpstream = parsedProxy.searchParams.get("u");
            const rawCt = parsedProxy.searchParams.get("ct");
            if (rawUpstream && !/\.m3u8(\?|$)/i.test(rawUpstream)) {
              targetUrl = rawUpstream;
              contentTypeHint = rawCt || "audio/mpeg";
            }
          } else if (!/\.m3u8(\?|$)/i.test(directFallback.streamUrl)) {
            targetUrl = directFallback.streamUrl;
            contentTypeHint = "audio/mpeg";
          }
        }
      }
      if (!targetUrl && hasPrivateCobaltConfigured(context.env)) {
        const cobalt = await resolveCobaltAudio(videoId, context.env).catch(() => null);
        if (cobalt?.url) {
          targetUrl = cobalt.url;
          contentTypeHint = cobalt.contentType || "audio/mpeg";
        }
      }
    }
    if (!targetUrl) {
      const extracted = await extractYouTubeStreamsFastDetailed(videoId, void 0, refresh);
      if (extracted.success && extracted.stream) {
        const stream = extracted.stream;
        const candidate = audioOnly ? stream.bestAudioStream?.url || stream.muxedStreams?.find((s) => s?.url && !/\.m3u8(\?|$)/i.test(s.url))?.url : stream.muxedStreams?.find((s) => s?.url)?.url || stream.hlsUrl || stream.adaptiveVideoStreams?.[0]?.url;
        if (candidate && (!audioOnly || !/\.m3u8(\?|$)/i.test(candidate))) {
          const ok = audioOnly ? await verifyAudioStreamUrl(candidate) : true;
          if (ok) targetUrl = candidate;
        }
      }
    }
    if (!targetUrl) {
      return new Response(JSON.stringify({ error: "No playable stream URL found" }), {
        status: 502,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }
    const parsedTarget = new URL(targetUrl);
    const baseHeaders = new Headers({ "User-Agent": UA6, Accept: "*/*" });
    if (parsedTarget.hostname.endsWith("sndcdn.com") || parsedTarget.hostname.endsWith("soundcloud.com")) {
      baseHeaders.set("Referer", "https://soundcloud.com/");
      baseHeaders.set("Origin", "https://soundcloud.com");
    }
    const forwardHeaders = new Headers(baseHeaders);
    const range = context.request.headers.get("range");
    if (range) forwardHeaders.set("Range", range);
    let upstream = await fetch(targetUrl, {
      method: context.request.method === "HEAD" ? "HEAD" : "GET",
      headers: forwardHeaders,
      redirect: "follow",
      signal: AbortSignal.timeout(15e3)
    });
    if ((upstream.status === 416 || upstream.status === 403 || upstream.status === 400) && range) {
      try {
        await upstream.body?.cancel();
      } catch {
      }
      upstream = await fetch(targetUrl, {
        method: context.request.method === "HEAD" ? "HEAD" : "GET",
        headers: baseHeaders,
        redirect: "follow",
        signal: AbortSignal.timeout(15e3)
      });
    }
    const ct = (upstream.headers.get("content-type") || "").toLowerCase();
    if (!upstream.ok && upstream.status !== 206 || ct.includes("text/html") || ct.includes("application/json")) {
      try {
        await upstream.body?.cancel();
      } catch {
      }
      return new Response(JSON.stringify({ error: `Upstream rejected stream (${upstream.status})` }), {
        status: 502,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }
    const outHeaders = new Headers(upstream.headers);
    if (!outHeaders.get("content-type") || outHeaders.get("content-type") === "application/octet-stream") {
      outHeaders.set("Content-Type", contentTypeHint);
    }
    outHeaders.set("Access-Control-Allow-Origin", "*");
    outHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
    outHeaders.set("Cache-Control", "no-transform, no-store");
    return new Response(context.request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err?.message || "YouTube stream failed") }), {
      status: 502,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
var UA6;
var init_yt_stream = __esm({
  "functions/api/yt-stream.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_youtubeInnertubeEngine();
    init_musicFallbackResolver();
    UA6 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
    __name(onRequest26, "onRequest");
  }
});

// functions/api/yt-bg-init.ts
var yt_bg_init_exports = {};
__export(yt_bg_init_exports, {
  onRequest: () => onRequest27
});
async function onRequest27(_context) {
  return new Response(JSON.stringify({ ok: false, disabled: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
var init_yt_bg_init = __esm({
  "functions/api/yt-bg-init.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(onRequest27, "onRequest");
  }
});

// functions/api/yt-bg-token.ts
var yt_bg_token_exports = {};
__export(yt_bg_token_exports, {
  onRequest: () => onRequest28
});
async function onRequest28(_context) {
  return new Response(JSON.stringify({ ok: false, disabled: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
var init_yt_bg_token = __esm({
  "functions/api/yt-bg-token.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    __name(onRequest28, "onRequest");
  }
});

// functions/api/yt-innertube/[[path]].ts
var path_exports8 = {};
__export(path_exports8, {
  onRequest: () => onRequest29
});
async function onRequest29(context) {
  try {
    const url = new URL(context.request.url);
    const rawPath = context.params?.path ? Array.isArray(context.params.path) ? context.params.path.join("/") : context.params.path : url.pathname.replace(/^\/api\/yt-innertube\/?/, "");
    const route = rawPath.replace(/^\/+|\/+$/g, "").toLowerCase();
    if (route === "home") {
      const category = url.searchParams.get("category") || "all";
      const continuation = url.searchParams.get("continuation");
      const vd = url.searchParams.get("vd") || void 0;
      const data = await browseYouTubeHome(category, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    if (route === "search") {
      const q = url.searchParams.get("q") || "";
      const filter = url.searchParams.get("filter") || "videos";
      const continuation = url.searchParams.get("continuation");
      const vd = url.searchParams.get("vd") || void 0;
      const data = await searchYouTubeVideos(q, filter, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    if (route === "shorts") {
      const topic = url.searchParams.get("topic") || "";
      const continuation = url.searchParams.get("continuation");
      const vd = url.searchParams.get("vd") || void 0;
      const data = await getYouTubeShortsFeed(topic, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    if (route === "watch") {
      const videoId = (url.searchParams.get("v") || "").trim();
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return new Response(JSON.stringify({ error: "Invalid videoId" }), { status: 400, headers: jsonHeaders });
      }
      const continuation = url.searchParams.get("continuation");
      const vd = url.searchParams.get("vd") || void 0;
      const data = await getYouTubeWatchData(videoId, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    if (route === "extract") {
      const videoId = (url.searchParams.get("v") || "").trim();
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return new Response(JSON.stringify({ error: "Invalid videoId" }), { status: 400, headers: jsonHeaders });
      }
      const refresh = url.searchParams.get("refresh") === "1" || url.searchParams.get("refresh") === "true";
      const result = await extractYouTubeStreamsFastDetailed(videoId, void 0, refresh);
      return new Response(JSON.stringify(result), { status: result.success ? 200 : 502, headers: jsonHeaders });
    }
    if (route === "proxy") {
      return await proxyYouTubeMediaWeb(context.request);
    }
    if (route === "caption") {
      const rawUrl = url.searchParams.get("url") || "";
      if (!rawUrl) {
        return new Response(JSON.stringify({ error: "Missing caption url" }), { status: 400, headers: jsonHeaders });
      }
      const vtt = await proxyYouTubeCaptionVtt(rawUrl);
      return new Response(vtt, {
        status: 200,
        headers: {
          "Content-Type": "text/vtt; charset=utf-8",
          "Access-Control-Allow-Origin": "*"
        }
      });
    }
    if (route === "auth/start") {
      const data = await startYouTubeTvOAuth(fetch);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    if (route === "auth/poll") {
      const body = await context.request.json().catch(() => ({}));
      const data = await pollYouTubeTvOAuth(body, fetch);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }
    return new Response(JSON.stringify({ error: `Unknown yt-innertube route: ${route}` }), {
      status: 404,
      headers: jsonHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err?.message || "Innertube worker error") }), {
      status: 502,
      headers: jsonHeaders
    });
  }
}
var jsonHeaders;
var init_path8 = __esm({
  "functions/api/yt-innertube/[[path]].ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_youtubeInnertubeEngine();
    jsonHeaders = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    };
    __name(onRequest29, "onRequest");
  }
});

// worker/wispServer.ts
var wispServer_exports = {};
__export(wispServer_exports, {
  HIGH_SECURITY_DOMAINS: () => HIGH_SECURITY_DOMAINS,
  handleWispRequest: () => handleWispRequest,
  isHighSecurityDomain: () => isHighSecurityDomain,
  resolveSocks5Config: () => resolveSocks5Config,
  resolveSocks5Pool: () => resolveSocks5Pool
});
function isHighSecurityDomain(hostname) {
  if (!hostname) return false;
  const h = hostname.toLowerCase().trim();
  if (/^(www\.|accounts\.|gemini\.|ogs\.|clients\d+\.)?google\.(com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2,3})$/.test(h)) {
    return true;
  }
  return HIGH_SECURITY_DOMAINS.some((domain2) => h === domain2 || h.endsWith("." + domain2));
}
function hashClientKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
function resolveSocks5Pool(env2, clientKey = "default") {
  const urlStr = env2?.SOCKS5_URL || env2?.RESIDENTIAL_PROXY_URL;
  if (urlStr) {
    const list = [];
    for (const raw of String(urlStr).split(",")) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        list.push({
          host: parsed.hostname,
          port: Number(parsed.port || 1080),
          user: parsed.username ? decodeURIComponent(parsed.username) : void 0,
          pass: parsed.password ? decodeURIComponent(parsed.password) : void 0
        });
      } catch {
      }
    }
    if (list.length > 0) {
      const start = hashClientKey(clientKey) % list.length;
      return [...list.slice(start), ...list.slice(0, start)];
    }
  }
  if (env2?.SOCKS5_HOST) {
    return [
      {
        host: env2.SOCKS5_HOST,
        port: Number(env2.SOCKS5_PORT || 1080),
        user: env2.SOCKS5_USER || void 0,
        pass: env2.SOCKS5_PASS || void 0
      }
    ];
  }
  return [];
}
function resolveSocks5Config(env2, clientKey = "default") {
  return resolveSocks5Pool(env2, clientKey)[0] || null;
}
async function openOutboundSocket(hostname, port) {
  const cf = await import("cloudflare:sockets");
  if (cf && typeof cf.connect === "function") {
    return cf.connect({ hostname, port });
  }
  throw new Error("cloudflare:sockets connect() unavailable in this runtime");
}
async function performSocks5Handshake(reader, writer, targetHost, targetPort, auth) {
  let buffer = new Uint8Array(0);
  const readExact = /* @__PURE__ */ __name(async (count) => {
    while (buffer.length < count) {
      const { done, value } = await reader.read();
      if (done || !value) {
        throw new Error("SOCKS5 connection closed unexpectedly during handshake");
      }
      const next = new Uint8Array(buffer.length + value.length);
      next.set(buffer, 0);
      next.set(value, buffer.length);
      buffer = next;
    }
    const chunk = buffer.subarray(0, count);
    buffer = buffer.subarray(count);
    return chunk;
  }, "readExact");
  if (auth?.user && auth?.pass) {
    await writer.write(new Uint8Array([5, 2, 0, 2]));
  } else {
    await writer.write(new Uint8Array([5, 1, 0]));
  }
  const methodResp = await readExact(2);
  if (methodResp[0] !== 5) {
    throw new Error(`Unsupported SOCKS version: ${methodResp[0]}`);
  }
  const selectedMethod = methodResp[1];
  if (selectedMethod === 2 && auth?.user && auth?.pass) {
    const userBytes = new TextEncoder().encode(auth.user);
    const passBytes = new TextEncoder().encode(auth.pass);
    const authReq = new Uint8Array(3 + userBytes.length + passBytes.length);
    authReq[0] = 1;
    authReq[1] = userBytes.length;
    authReq.set(userBytes, 2);
    authReq[2 + userBytes.length] = passBytes.length;
    authReq.set(passBytes, 3 + userBytes.length);
    await writer.write(authReq);
    const authResp = await readExact(2);
    if (authResp[1] !== 0) {
      throw new Error(`SOCKS5 authentication failed (status ${authResp[1]})`);
    }
  } else if (selectedMethod !== 0) {
    throw new Error(`SOCKS5 proxy rejected authentication (method ${selectedMethod})`);
  }
  const hostBytes = new TextEncoder().encode(targetHost);
  const connectReq = new Uint8Array(7 + hostBytes.length);
  connectReq[0] = 5;
  connectReq[1] = 1;
  connectReq[2] = 0;
  connectReq[3] = 3;
  connectReq[4] = hostBytes.length;
  connectReq.set(hostBytes, 5);
  connectReq[5 + hostBytes.length] = targetPort >> 8 & 255;
  connectReq[6 + hostBytes.length] = targetPort & 255;
  await writer.write(connectReq);
  const head = await readExact(4);
  if (head[0] !== 5 || head[1] !== 0) {
    throw new Error(`SOCKS5 connect request failed with status ${head[1]}`);
  }
  const atyp = head[3];
  if (atyp === 1) {
    await readExact(6);
  } else if (atyp === 3) {
    const dLen = (await readExact(1))[0];
    await readExact(dLen + 2);
  } else if (atyp === 4) {
    await readExact(18);
  }
  return { leftover: buffer.length > 0 ? buffer : null };
}
async function handleWispRequest(request, env2) {
  const upgradeHeader = request.headers.get("Upgrade");
  if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
    return new Response("Wisp Server Active", { status: 200 });
  }
  const WebSocketPairCtor = globalThis.WebSocketPair;
  if (!WebSocketPairCtor) {
    return new Response("WebSocketPair not available in this runtime", { status: 501 });
  }
  const pair = new WebSocketPairCtor();
  const [client, server] = [pair[0], pair[1]];
  server.accept();
  const streams = /* @__PURE__ */ new Map();
  const clientKey = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("user-agent") || "default";
  const socks5Pool = resolveSocks5Pool(env2, clientKey);
  const safeWsSend = /* @__PURE__ */ __name((payload) => {
    if (typeof server.readyState === "number" && server.readyState !== 1) return;
    try {
      server.send(payload);
    } catch {
    }
  }, "safeWsSend");
  const initContinue = new Uint8Array(9);
  initContinue[0] = PACKET_TYPE_CONTINUE;
  new DataView(initContinue.buffer).setUint32(1, 0, true);
  new DataView(initContinue.buffer).setUint32(5, WISP_SEND_BUFFER_SIZE, true);
  safeWsSend(initContinue);
  const sendClose = /* @__PURE__ */ __name((streamId, reason = CLOSE_REASON_VOLUNTARY) => {
    const closePacket = new Uint8Array(6);
    closePacket[0] = PACKET_TYPE_CLOSE;
    new DataView(closePacket.buffer).setUint32(1, streamId, true);
    closePacket[5] = reason;
    safeWsSend(closePacket);
  }, "sendClose");
  const closeStream = /* @__PURE__ */ __name(async (streamId, reason) => {
    const stream = streams.get(streamId);
    if (!stream || stream.closed) return;
    stream.closed = true;
    streams.delete(streamId);
    if (reason !== void 0) {
      sendClose(streamId, reason);
    }
    try {
      void stream.reader.cancel().catch(() => {
      });
      void stream.writer.abort().catch(() => {
      });
      stream.socket.close();
    } catch {
    }
  }, "closeStream");
  const cleanupAll = /* @__PURE__ */ __name(() => {
    for (const id of Array.from(streams.keys())) {
      void closeStream(id);
    }
  }, "cleanupAll");
  server.addEventListener("close", cleanupAll);
  server.addEventListener("error", cleanupAll);
  server.addEventListener("message", async (event) => {
    if (typeof event.data === "string") {
      const trimmed = event.data.trim();
      const lower = trimmed.toLowerCase();
      if (lower === '{"type":"ping"}' || lower === "ping" || lower === '{"type":"pong"}' || lower === "pong") {
        if (lower.includes("ping")) {
          safeWsSend(trimmed === '{"type":"PING"}' ? '{"type":"PONG"}' : '{"type":"pong"}');
        }
        return;
      }
    }
    const byteLen = event.data?.byteLength || event.data?.length || 0;
    if (byteLen > 32 * 1024 * 1024) {
      try {
        server.close(1009, "Message exceeds 32 MiB limit");
      } catch {
      }
      cleanupAll();
      return;
    }
    if (!(event.data instanceof ArrayBuffer) && !ArrayBuffer.isView(event.data)) {
      return;
    }
    const rawBytes = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength);
    if (rawBytes.length < 5) return;
    const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
    const packetType = rawBytes[0];
    const streamId = view.getUint32(1, true);
    switch (packetType) {
      case PACKET_TYPE_CONNECT: {
        if (streams.has(streamId)) {
          sendClose(streamId, CLOSE_REASON_NETWORK_ERROR);
          return;
        }
        if (rawBytes.length < 8) {
          sendClose(streamId, CLOSE_REASON_NETWORK_ERROR);
          return;
        }
        const streamType = rawBytes[5];
        const port = view.getUint16(6, true);
        if (streamType !== 1) {
          sendClose(streamId, CLOSE_REASON_INCOMPATIBLE_EXT);
          return;
        }
        const rawTargetHost = new TextDecoder().decode(rawBytes.subarray(8)).trim();
        const safeSearchHostMap = {
          "forcesafesearch.google.com": "www.google.com",
          "safe.duckduckgo.com": "duckduckgo.com",
          "strict.bing.com": "www.bing.com",
          "forcesafesearch.bing.com": "www.bing.com",
          "restrict.youtube.com": "www.youtube.com",
          "restrictmoderate.youtube.com": "www.youtube.com",
          "safesearch.pixabay.com": "pixabay.com"
        };
        const targetHost = safeSearchHostMap[rawTargetHost.toLowerCase()] || rawTargetHost;
        if (!targetHost || port <= 0 || port > 65535) {
          sendClose(streamId, CLOSE_REASON_NETWORK_ERROR);
          return;
        }
        const isHighSecurity = isHighSecurityDomain(targetHost);
        const shouldUseSocks5 = isHighSecurity && socks5Pool.length > 0;
        (async () => {
          let socket = null;
          let leftover = null;
          try {
            if (shouldUseSocks5) {
              for (let attempt = 0; attempt < Math.min(socks5Pool.length, 2); attempt++) {
                const socksCfg = socks5Pool[attempt];
                let candidateSocket = null;
                try {
                  candidateSocket = await openOutboundSocket(socksCfg.host, socksCfg.port);
                  const r = candidateSocket.readable.getReader();
                  const w = candidateSocket.writable.getWriter();
                  try {
                    const res = await performSocks5Handshake(
                      r,
                      w,
                      targetHost,
                      port,
                      socksCfg.user && socksCfg.pass ? { user: socksCfg.user, pass: socksCfg.pass } : void 0
                    );
                    leftover = res.leftover;
                    r.releaseLock();
                    w.releaseLock();
                    socket = candidateSocket;
                    break;
                  } catch (handshakeErr) {
                    try {
                      r.releaseLock();
                    } catch {
                    }
                    try {
                      w.releaseLock();
                    } catch {
                    }
                    try {
                      candidateSocket.close();
                    } catch {
                    }
                  }
                } catch {
                  try {
                    candidateSocket?.close();
                  } catch {
                  }
                }
              }
              if (!socket) {
                socket = await openOutboundSocket(targetHost, port);
              }
            } else {
              socket = await Promise.race([
                openOutboundSocket(targetHost, port),
                new Promise((_, reject) => setTimeout(() => reject(new Error("Outbound TCP connect timed out")), 1e4))
              ]);
            }
            if (socket?.opened && typeof socket.opened.then === "function") {
              await Promise.race([
                socket.opened,
                new Promise((_, reject) => setTimeout(() => reject(new Error("Outbound TCP connect timed out")), 1e4))
              ]);
            }
            const streamWriter = socket.writable.getWriter();
            const streamReader = socket.readable.getReader();
            const active = {
              streamId,
              socket,
              writer: streamWriter,
              reader: streamReader,
              closed: false,
              clientDataPackets: 0
            };
            streams.set(streamId, active);
            const cont = new Uint8Array(9);
            cont[0] = PACKET_TYPE_CONTINUE;
            new DataView(cont.buffer).setUint32(1, streamId, true);
            new DataView(cont.buffer).setUint32(5, WISP_SEND_BUFFER_SIZE, true);
            safeWsSend(cont);
            const sendChunkedData = /* @__PURE__ */ __name((chunk) => {
              const MAX_FRAME = 65536;
              for (let offset = 0; offset < chunk.length; offset += MAX_FRAME) {
                const slice = chunk.subarray(offset, Math.min(offset + MAX_FRAME, chunk.length));
                const dataPacket = new Uint8Array(5 + slice.length);
                dataPacket[0] = PACKET_TYPE_DATA;
                new DataView(dataPacket.buffer).setUint32(1, streamId, true);
                dataPacket.set(slice, 5);
                safeWsSend(dataPacket);
              }
            }, "sendChunkedData");
            if (leftover && leftover.length > 0) {
              sendChunkedData(leftover);
            }
            (async () => {
              try {
                while (!active.closed) {
                  const { done, value } = await streamReader.read();
                  if (done || !value) break;
                  sendChunkedData(value);
                }
              } catch {
              }
              await closeStream(streamId, CLOSE_REASON_VOLUNTARY);
            })();
          } catch (err) {
            sendClose(streamId, CLOSE_REASON_CONN_REFUSED);
          }
        })();
        break;
      }
      case PACKET_TYPE_DATA: {
        const stream = streams.get(streamId);
        if (!stream || stream.closed) return;
        const payload = rawBytes.subarray(5);
        if (payload.length > 0) {
          try {
            await stream.writer.write(payload);
            stream.clientDataPackets++;
            if (stream.clientDataPackets % 32 === 0) {
              const contAck = new Uint8Array(9);
              contAck[0] = PACKET_TYPE_CONTINUE;
              new DataView(contAck.buffer).setUint32(1, streamId, true);
              new DataView(contAck.buffer).setUint32(5, WISP_SEND_BUFFER_SIZE, true);
              safeWsSend(contAck);
            }
          } catch {
            await closeStream(streamId, CLOSE_REASON_NETWORK_ERROR);
          }
        }
        break;
      }
      case PACKET_TYPE_CONTINUE: {
        break;
      }
      case PACKET_TYPE_CLOSE: {
        await closeStream(streamId);
        break;
      }
      case PACKET_TYPE_INFO: {
        const infoReply = new Uint8Array([PACKET_TYPE_INFO, 0, 0, 0, 0, 2, 0]);
        safeWsSend(infoReply);
        break;
      }
    }
  });
  const requestedProtocol = request.headers.get("Sec-WebSocket-Protocol");
  const responseHeaders = {};
  if (requestedProtocol) {
    const tokens = requestedProtocol.split(",").map((p) => p.trim()).filter(Boolean);
    if (tokens.includes("wisp-v2")) {
      responseHeaders["Sec-WebSocket-Protocol"] = "wisp-v2";
    } else if (tokens.includes("wisp-v1")) {
      responseHeaders["Sec-WebSocket-Protocol"] = "wisp-v1";
    } else if (tokens.length > 0) {
      responseHeaders["Sec-WebSocket-Protocol"] = tokens[0];
    }
  }
  return new Response(null, {
    status: 101,
    webSocket: client,
    headers: responseHeaders
  });
}
var PACKET_TYPE_CONNECT, PACKET_TYPE_DATA, PACKET_TYPE_CONTINUE, PACKET_TYPE_CLOSE, PACKET_TYPE_INFO, CLOSE_REASON_VOLUNTARY, CLOSE_REASON_NETWORK_ERROR, CLOSE_REASON_INCOMPATIBLE_EXT, CLOSE_REASON_CONN_REFUSED, HIGH_SECURITY_DOMAINS, WISP_SEND_BUFFER_SIZE;
var init_wispServer = __esm({
  "worker/wispServer.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    PACKET_TYPE_CONNECT = 1;
    PACKET_TYPE_DATA = 2;
    PACKET_TYPE_CONTINUE = 3;
    PACKET_TYPE_CLOSE = 4;
    PACKET_TYPE_INFO = 5;
    CLOSE_REASON_VOLUNTARY = 2;
    CLOSE_REASON_NETWORK_ERROR = 3;
    CLOSE_REASON_INCOMPATIBLE_EXT = 4;
    CLOSE_REASON_CONN_REFUSED = 68;
    HIGH_SECURITY_DOMAINS = [
      "google.com",
      "youtube.com",
      "googlevideo.com",
      "gstatic.com",
      "ytimg.com",
      "ggpht.com",
      "doubleclick.net",
      "googleusercontent.com",
      "googleapis.com",
      "withgoogle.com",
      "pki.goog",
      "g.co",
      "goo.gl",
      "duckduckgo.com",
      "duck.com",
      "startpage.com",
      "search.brave.com",
      "brave.com",
      "bing.com",
      "discord.com",
      "discordapp.com",
      "challenges.cloudflare.com",
      "cloudflare.com",
      "turnstile.com",
      "recaptcha.net",
      "hcaptcha.com",
      "arkoselabs.com",
      "funcaptcha.com",
      "openai.com",
      "chatgpt.com",
      "ipinfo.io",
      "ip-api.com",
      "whoer.net",
      "bot.sannysoft.com"
    ];
    __name(isHighSecurityDomain, "isHighSecurityDomain");
    __name(hashClientKey, "hashClientKey");
    __name(resolveSocks5Pool, "resolveSocks5Pool");
    __name(resolveSocks5Config, "resolveSocks5Config");
    __name(openOutboundSocket, "openOutboundSocket");
    __name(performSocks5Handshake, "performSocks5Handshake");
    WISP_SEND_BUFFER_SIZE = 128;
    __name(handleWispRequest, "handleWispRequest");
  }
});

// node_modules/meriyah/dist/meriyah.mjs
function isIdentifierStart(code) {
  return code <= 127 ? isIdStart[code] > 0 : isIDStart(code);
}
function isIdentifierPart(code) {
  return code <= 127 ? isIdPart[code] > 0 : isIDContinue(code) || (code === 8204 || code === 8205);
}
function advanceChar(parser) {
  parser.column++;
  return parser.currentChar = parser.source.charCodeAt(++parser.index);
}
function consumePossibleSurrogatePair(parser) {
  const hi = parser.currentChar;
  if ((hi & 64512) !== 55296)
    return 0;
  const lo = parser.source.charCodeAt(parser.index + 1);
  if ((lo & 64512) !== 56320)
    return 0;
  return 65536 + ((hi & 1023) << 10) + (lo & 1023);
}
function consumeLineFeed(parser) {
  const isAfterCR = parser.source.charCodeAt(parser.index - 1) === 13;
  parser.currentChar = parser.source.charCodeAt(++parser.index);
  parser.flags |= 1;
  if (!isAfterCR) {
    parser.column = 0;
    parser.line++;
  }
}
function scanNewLine(parser) {
  parser.flags |= 1;
  parser.currentChar = parser.source.charCodeAt(++parser.index);
  parser.column = 0;
  parser.line++;
}
function isExoticECMAScriptWhitespace(ch) {
  return ch === 160 || ch === 65279 || ch === 133 || ch === 5760 || ch >= 8192 && ch <= 8203 || ch === 8239 || ch === 8287 || ch === 12288 || ch === 8201 || ch === 65519;
}
function toHex(code) {
  return code < 65 ? code - 48 : code - 65 + 10 & 15;
}
function convertTokenType(t) {
  switch (t) {
    case 134283266:
      return "NumericLiteral";
    case 134283267:
      return "StringLiteral";
    case 86021:
    case 86022:
      return "BooleanLiteral";
    case 86023:
      return "NullLiteral";
    case 65540:
      return "RegularExpression";
    case 67174408:
    case 67174409:
    case 132:
      return "TemplateLiteral";
    default:
      if ((t & 143360) === 143360)
        return "Identifier";
      if ((t & 4096) === 4096)
        return "Keyword";
      return "Punctuator";
  }
}
function skipHashBang(parser) {
  const { source } = parser;
  if (parser.currentChar === 35 && source.charCodeAt(parser.index + 1) === 33) {
    advanceChar(parser);
    advanceChar(parser);
    skipSingleLineComment(parser, source, 0, 4, parser.tokenStart);
  }
}
function skipSingleHTMLComment(parser, source, state, context, type, start) {
  if (context & 2)
    parser.report(0);
  return skipSingleLineComment(parser, source, state, type, start);
}
function skipSingleLineComment(parser, source, state, type, start) {
  const { index } = parser;
  parser.tokenIndex = parser.index;
  parser.tokenLine = parser.line;
  parser.tokenColumn = parser.column;
  while (parser.index < parser.end) {
    if (CharTypes[parser.currentChar] & 8) {
      const isCR = parser.currentChar === 13;
      scanNewLine(parser);
      if (isCR && parser.index < parser.end && parser.currentChar === 10)
        parser.currentChar = source.charCodeAt(++parser.index);
      break;
    } else if ((parser.currentChar ^ 8232) <= 1) {
      scanNewLine(parser);
      break;
    }
    advanceChar(parser);
    parser.tokenIndex = parser.index;
    parser.tokenLine = parser.line;
    parser.tokenColumn = parser.column;
  }
  if (parser.options.onComment) {
    const loc = {
      start: {
        line: start.line,
        column: start.column
      },
      end: {
        line: parser.tokenLine,
        column: parser.tokenColumn
      }
    };
    parser.options.onComment(CommentTypes[type & 255], source.slice(index, parser.tokenIndex), start.index, parser.tokenIndex, loc);
  }
  return state | 1;
}
function skipMultiLineComment(parser, source, state) {
  const { index } = parser;
  while (parser.index < parser.end) {
    if (parser.currentChar < 43) {
      let skippedOneAsterisk = false;
      while (parser.currentChar === 42) {
        skippedOneAsterisk = true;
        if (advanceChar(parser) === 47) {
          advanceChar(parser);
          if (parser.options.onComment) {
            const loc = {
              start: {
                line: parser.tokenLine,
                column: parser.tokenColumn
              },
              end: {
                line: parser.line,
                column: parser.column
              }
            };
            parser.options.onComment(CommentTypes[1 & 255], source.slice(index, parser.index - 2), index - 2, parser.index, loc);
          }
          parser.tokenIndex = parser.index;
          parser.tokenLine = parser.line;
          parser.tokenColumn = parser.column;
          return state;
        }
      }
      if (skippedOneAsterisk) {
        continue;
      }
      if (CharTypes[parser.currentChar] & 8) {
        state |= 1;
        if (parser.currentChar === 13) {
          scanNewLine(parser);
        } else {
          consumeLineFeed(parser);
        }
      } else {
        advanceChar(parser);
      }
    } else if ((parser.currentChar ^ 8232) <= 1) {
      state |= 1;
      scanNewLine(parser);
    } else {
      advanceChar(parser);
    }
  }
  parser.report(18);
}
function scanIdentifier(parser, context, isValidAsKeyword) {
  while (isIdPart[advanceChar(parser)])
    ;
  parser.tokenValue = parser.source.slice(parser.tokenIndex, parser.index);
  if (parser.currentChar === 92 || parser.currentChar > 126) {
    return scanIdentifierSlowCase(parser, context, 0, isValidAsKeyword);
  }
  const length = parser.index - parser.tokenIndex;
  if (length < minKeywordLength || length > maxKeywordLength)
    return 208897;
  return descKeywordTable.get(parser.tokenValue) ?? 208897;
}
function scanUnicodeIdentifier(parser, context) {
  const cookedChar = scanIdentifierUnicodeEscape(parser);
  if (!isIdentifierStart(cookedChar))
    parser.report(5);
  parser.tokenValue = String.fromCodePoint(cookedChar);
  return scanIdentifierSlowCase(parser, context, 1, CharTypes[cookedChar] & 4);
}
function scanIdentifierSlowCase(parser, context, hasEscape, isValidAsKeyword) {
  let start = parser.index;
  while (parser.index < parser.end) {
    if (parser.currentChar === 92) {
      parser.tokenValue += parser.source.slice(start, parser.index);
      hasEscape = 1;
      const code = scanIdentifierUnicodeEscape(parser);
      if (!isIdentifierPart(code))
        parser.report(5);
      isValidAsKeyword = isValidAsKeyword && CharTypes[code] & 4;
      parser.tokenValue += String.fromCodePoint(code);
      start = parser.index;
    } else {
      const merged = consumePossibleSurrogatePair(parser);
      if (merged > 0) {
        if (!isIdentifierPart(merged)) {
          parser.report(20, String.fromCodePoint(merged));
        }
        parser.currentChar = merged;
        parser.index++;
        parser.column++;
      } else if (!isIdentifierPart(parser.currentChar)) {
        break;
      }
      advanceChar(parser);
    }
  }
  if (parser.index <= parser.end) {
    parser.tokenValue += parser.source.slice(start, parser.index);
  }
  const { length } = parser.tokenValue;
  if (isValidAsKeyword && length >= minKeywordLength && length <= maxKeywordLength) {
    const token = descKeywordTable.get(parser.tokenValue);
    if (token === void 0)
      return 208897 | (hasEscape ? -2147483648 : 0);
    if (!hasEscape)
      return token;
    if (token === 209006) {
      if ((context & (2 | 2048)) === 0) {
        return token | -2147483648;
      }
      return -2147483527;
    }
    if (context & 1) {
      if (token === 36970) {
        return -2147483526;
      }
      if ((token & 36864) === 36864) {
        return -2147483526;
      }
      if ((token & 20480) === 20480) {
        if (context & 262144 && (context & 8) === 0) {
          return token | -2147483648;
        } else {
          return -2147483527;
        }
      }
      return 209019 | -2147483648;
    }
    if (context & 262144 && (context & 8) === 0 && (token & 20480) === 20480) {
      return token | -2147483648;
    }
    if (token === 241771) {
      return context & 262144 ? 209019 | -2147483648 : context & 1024 ? -2147483527 : token | -2147483648;
    }
    if (token === 209005) {
      return 209019 | -2147483648;
    }
    if ((token & 36864) === 36864) {
      return token | 12288 | -2147483648;
    }
    return -2147483527;
  }
  return 208897 | (hasEscape ? -2147483648 : 0);
}
function scanPrivateIdentifier(parser) {
  let char = advanceChar(parser);
  if (char === 92)
    return 131;
  const merged = consumePossibleSurrogatePair(parser);
  if (merged)
    char = merged;
  if (!isIdentifierStart(char))
    parser.report(96);
  return 131;
}
function scanIdentifierUnicodeEscape(parser) {
  if (parser.source.charCodeAt(parser.index + 1) !== 117) {
    parser.report(5);
  }
  parser.currentChar = parser.source.charCodeAt(parser.index += 2);
  parser.column += 2;
  return scanUnicodeEscape(parser);
}
function scanUnicodeEscape(parser) {
  let codePoint = 0;
  const char = parser.currentChar;
  if (char === 123) {
    const begin = parser.index - 2;
    while (CharTypes[advanceChar(parser)] & 64) {
      codePoint = codePoint << 4 | toHex(parser.currentChar);
      if (codePoint > 1114111)
        throw new ParseError({ index: begin, line: parser.line, column: parser.column }, parser.currentLocation, 104);
    }
    if (parser.currentChar !== 125) {
      throw new ParseError({ index: begin, line: parser.line, column: parser.column }, parser.currentLocation, 7);
    }
    advanceChar(parser);
    return codePoint;
  }
  if ((CharTypes[char] & 64) === 0)
    parser.report(7);
  const char2 = parser.source.charCodeAt(parser.index + 1);
  if ((CharTypes[char2] & 64) === 0)
    parser.report(7);
  const char3 = parser.source.charCodeAt(parser.index + 2);
  if ((CharTypes[char3] & 64) === 0)
    parser.report(7);
  const char4 = parser.source.charCodeAt(parser.index + 3);
  if ((CharTypes[char4] & 64) === 0)
    parser.report(7);
  codePoint = toHex(char) << 12 | toHex(char2) << 8 | toHex(char3) << 4 | toHex(char4);
  parser.currentChar = parser.source.charCodeAt(parser.index += 4);
  parser.column += 4;
  return codePoint;
}
function scanNumber(parser, context, kind) {
  let char = parser.currentChar;
  let value = 0;
  let digit = 9;
  let atStart = kind & 64 ? 0 : 1;
  let digits = 0;
  let allowSeparator = 0;
  if (kind & 64) {
    value = "." + scanDecimalDigitsOrSeparator(parser, char);
    char = parser.currentChar;
    if (char === 110)
      parser.report(12);
  } else {
    if (char === 48) {
      char = advanceChar(parser);
      if ((char | 32) === 120) {
        kind = 8 | 128;
        char = advanceChar(parser);
        while (CharTypes[char] & (64 | 4096)) {
          if (char === 95) {
            if (!allowSeparator)
              parser.report(154);
            allowSeparator = 0;
            char = advanceChar(parser);
            continue;
          }
          allowSeparator = 1;
          value = value * 16 + toHex(char);
          digits++;
          char = advanceChar(parser);
        }
        if (digits === 0 || !allowSeparator) {
          parser.report(digits === 0 ? 21 : 155);
        }
      } else if ((char | 32) === 111) {
        kind = 4 | 128;
        char = advanceChar(parser);
        while (CharTypes[char] & (32 | 4096)) {
          if (char === 95) {
            if (!allowSeparator) {
              parser.report(154);
            }
            allowSeparator = 0;
            char = advanceChar(parser);
            continue;
          }
          allowSeparator = 1;
          value = value * 8 + (char - 48);
          digits++;
          char = advanceChar(parser);
        }
        if (digits === 0 || !allowSeparator) {
          parser.report(digits === 0 ? 0 : 155);
        }
      } else if ((char | 32) === 98) {
        kind = 2 | 128;
        char = advanceChar(parser);
        while (CharTypes[char] & (128 | 4096)) {
          if (char === 95) {
            if (!allowSeparator) {
              parser.report(154);
            }
            allowSeparator = 0;
            char = advanceChar(parser);
            continue;
          }
          allowSeparator = 1;
          value = value * 2 + (char - 48);
          digits++;
          char = advanceChar(parser);
        }
        if (digits === 0 || !allowSeparator) {
          parser.report(digits === 0 ? 0 : 155);
        }
      } else if (CharTypes[char] & 32) {
        if (context & 1)
          parser.report(1);
        kind = 1;
        while (CharTypes[char] & 16) {
          if (CharTypes[char] & 512) {
            kind = 32;
            atStart = 0;
            break;
          }
          value = value * 8 + (char - 48);
          char = advanceChar(parser);
        }
      } else if (CharTypes[char] & 512) {
        if (context & 1)
          parser.report(1);
        parser.flags |= 64;
        kind = 32;
      } else if (char === 95) {
        parser.report(0);
      }
    }
    if (kind & 48) {
      if (atStart) {
        while (digit >= 0 && CharTypes[char] & (16 | 4096)) {
          if (char === 95) {
            char = advanceChar(parser);
            if (char === 95 || kind & 32) {
              throw new ParseError(parser.currentLocation, { index: parser.index + 1, line: parser.line, column: parser.column }, 154);
            }
            allowSeparator = 1;
            continue;
          }
          allowSeparator = 0;
          value = 10 * value + (char - 48);
          char = advanceChar(parser);
          --digit;
        }
        if (allowSeparator) {
          throw new ParseError(parser.currentLocation, { index: parser.index + 1, line: parser.line, column: parser.column }, 155);
        }
        if (digit >= 0 && !isIdentifierStart(char) && char !== 46) {
          parser.tokenValue = value;
          if (parser.options.raw)
            parser.tokenRaw = parser.source.slice(parser.tokenIndex, parser.index);
          return 134283266;
        }
      }
      value += scanDecimalDigitsOrSeparator(parser, char);
      char = parser.currentChar;
      if (char === 46) {
        if (advanceChar(parser) === 95)
          parser.report(0);
        kind = 64;
        value += "." + scanDecimalDigitsOrSeparator(parser, parser.currentChar);
        char = parser.currentChar;
      }
    }
  }
  const end = parser.index;
  let isBigInt = 0;
  if (char === 110 && kind & 128) {
    isBigInt = 1;
    char = advanceChar(parser);
  } else {
    if ((char | 32) === 101) {
      char = advanceChar(parser);
      if (CharTypes[char] & 256)
        char = advanceChar(parser);
      const { index } = parser;
      if ((CharTypes[char] & 16) === 0)
        parser.report(11);
      value += parser.source.substring(end, index) + scanDecimalDigitsOrSeparator(parser, char);
      char = parser.currentChar;
    }
  }
  if (parser.index < parser.end && CharTypes[char] & 16 || isIdentifierStart(char)) {
    parser.report(13);
  }
  if (isBigInt) {
    parser.tokenRaw = parser.source.slice(parser.tokenIndex, parser.index);
    parser.tokenValue = BigInt(parser.tokenRaw.slice(0, -1).replaceAll("_", ""));
    return 134283389;
  }
  parser.tokenValue = kind & (1 | 2 | 8 | 4) ? value : kind & 32 ? parseFloat(parser.source.substring(parser.tokenIndex, parser.index)) : +value;
  if (parser.options.raw)
    parser.tokenRaw = parser.source.slice(parser.tokenIndex, parser.index);
  return 134283266;
}
function scanDecimalDigitsOrSeparator(parser, char) {
  let allowSeparator = 0;
  let start = parser.index;
  let ret = "";
  while (CharTypes[char] & (16 | 4096)) {
    if (char === 95) {
      const { index } = parser;
      char = advanceChar(parser);
      if (char === 95) {
        throw new ParseError(parser.currentLocation, { index: parser.index + 1, line: parser.line, column: parser.column }, 154);
      }
      allowSeparator = 1;
      ret += parser.source.substring(start, index);
      start = parser.index;
      continue;
    }
    allowSeparator = 0;
    char = advanceChar(parser);
  }
  if (allowSeparator) {
    throw new ParseError(parser.currentLocation, { index: parser.index + 1, line: parser.line, column: parser.column }, 155);
  }
  return ret + parser.source.substring(start, parser.index);
}
function scanRegularExpression(parser) {
  const bodyStart = parser.index;
  let preparseState = RegexState.Empty;
  loop: while (true) {
    const ch = parser.currentChar;
    advanceChar(parser);
    if (preparseState & RegexState.Escape) {
      preparseState &= ~RegexState.Escape;
    } else {
      switch (ch) {
        case 47:
          if (!preparseState)
            break loop;
          else
            break;
        case 92:
          preparseState |= RegexState.Escape;
          break;
        case 91:
          preparseState |= RegexState.Class;
          break;
        case 93:
          preparseState &= RegexState.Escape;
          break;
      }
    }
    if (ch === 13 || ch === 10 || ch === 8232 || ch === 8233) {
      parser.report(34);
    }
    if (parser.index >= parser.source.length) {
      return parser.report(34);
    }
  }
  const bodyEnd = parser.index - 1;
  let mask = RegexFlags.Empty;
  let char = parser.currentChar;
  const { index: flagStart } = parser;
  while (isIdentifierPart(char)) {
    switch (char) {
      case 103:
        if (mask & RegexFlags.Global)
          parser.report(36, "g");
        mask |= RegexFlags.Global;
        break;
      case 105:
        if (mask & RegexFlags.IgnoreCase)
          parser.report(36, "i");
        mask |= RegexFlags.IgnoreCase;
        break;
      case 109:
        if (mask & RegexFlags.Multiline)
          parser.report(36, "m");
        mask |= RegexFlags.Multiline;
        break;
      case 117:
        if (mask & RegexFlags.Unicode)
          parser.report(36, "u");
        if (mask & RegexFlags.UnicodeSets)
          parser.report(36, "vu");
        mask |= RegexFlags.Unicode;
        break;
      case 118:
        if (mask & RegexFlags.Unicode)
          parser.report(36, "uv");
        if (mask & RegexFlags.UnicodeSets)
          parser.report(36, "v");
        mask |= RegexFlags.UnicodeSets;
        break;
      case 121:
        if (mask & RegexFlags.Sticky)
          parser.report(36, "y");
        mask |= RegexFlags.Sticky;
        break;
      case 115:
        if (mask & RegexFlags.DotAll)
          parser.report(36, "s");
        mask |= RegexFlags.DotAll;
        break;
      case 100:
        if (mask & RegexFlags.Indices)
          parser.report(36, "d");
        mask |= RegexFlags.Indices;
        break;
      default:
        parser.report(35);
    }
    char = advanceChar(parser);
  }
  const flags = parser.source.slice(flagStart, parser.index);
  const pattern = parser.source.slice(bodyStart, bodyEnd);
  parser.tokenRegExp = { pattern, flags };
  if (parser.options.raw)
    parser.tokenRaw = parser.source.slice(parser.tokenIndex, parser.index);
  parser.tokenValue = validate(parser, pattern, flags);
  return 65540;
}
function validate(parser, pattern, flags) {
  try {
    return new RegExp(pattern, flags);
  } catch {
    if (!parser.options.validateRegex) {
      return null;
    }
    parser.report(34);
  }
}
function scanString(parser, context, quote) {
  const { index: start } = parser;
  let ret = "";
  let char = advanceChar(parser);
  let marker = parser.index;
  while ((CharTypes[char] & 8) === 0) {
    if (char === quote) {
      ret += parser.source.slice(marker, parser.index);
      advanceChar(parser);
      if (parser.options.raw)
        parser.tokenRaw = parser.source.slice(start, parser.index);
      parser.tokenValue = ret;
      return 134283267;
    }
    if ((char & 8) === 8 && char === 92) {
      ret += parser.source.slice(marker, parser.index);
      char = advanceChar(parser);
      if (char < 127 || char === 8232 || char === 8233) {
        const code = parseEscape(parser, context, char);
        if (code >= 0)
          ret += String.fromCodePoint(code);
        else
          handleStringError(parser, code, 0);
      } else {
        ret += String.fromCodePoint(char);
      }
      marker = parser.index + 1;
    } else if (char === 8232 || char === 8233) {
      parser.column = -1;
      parser.line++;
    }
    if (parser.index >= parser.end)
      parser.report(16);
    char = advanceChar(parser);
  }
  parser.report(16);
}
function parseEscape(parser, context, first, isTemplate = 0) {
  switch (first) {
    case 98:
      return 8;
    case 102:
      return 12;
    case 114:
      return 13;
    case 110:
      return 10;
    case 116:
      return 9;
    case 118:
      return 11;
    case 13: {
      if (parser.index < parser.end) {
        const nextChar = parser.source.charCodeAt(parser.index + 1);
        if (nextChar === 10) {
          parser.index = parser.index + 1;
          parser.currentChar = nextChar;
        }
      }
    }
    case 10:
    case 8232:
    case 8233:
      parser.column = -1;
      parser.line++;
      return -1;
    case 48:
    case 49:
    case 50:
    case 51: {
      let code = first - 48;
      let index = parser.index + 1;
      let column = parser.column + 1;
      if (index < parser.end) {
        const next = parser.source.charCodeAt(index);
        if ((CharTypes[next] & 32) === 0) {
          if (code !== 0 || CharTypes[next] & 512) {
            if (context & 1 || isTemplate)
              return -2;
            parser.flags |= 64;
          }
        } else if (context & 1 || isTemplate) {
          return -2;
        } else {
          parser.currentChar = next;
          code = code << 3 | next - 48;
          index++;
          column++;
          if (index < parser.end) {
            const next2 = parser.source.charCodeAt(index);
            if (CharTypes[next2] & 32) {
              parser.currentChar = next2;
              code = code << 3 | next2 - 48;
              index++;
              column++;
            }
          }
          parser.flags |= 64;
        }
        parser.index = index - 1;
        parser.column = column - 1;
      }
      return code;
    }
    case 52:
    case 53:
    case 54:
    case 55: {
      if (isTemplate || context & 1)
        return -2;
      let code = first - 48;
      const index = parser.index + 1;
      const column = parser.column + 1;
      if (index < parser.end) {
        const next = parser.source.charCodeAt(index);
        if (CharTypes[next] & 32) {
          code = code << 3 | next - 48;
          parser.currentChar = next;
          parser.index = index;
          parser.column = column;
        }
      }
      parser.flags |= 64;
      return code;
    }
    case 120: {
      const ch1 = advanceChar(parser);
      if ((CharTypes[ch1] & 64) === 0)
        return -4;
      const hi = toHex(ch1);
      const ch2 = advanceChar(parser);
      if ((CharTypes[ch2] & 64) === 0)
        return -4;
      const lo = toHex(ch2);
      return hi << 4 | lo;
    }
    case 117: {
      const ch = advanceChar(parser);
      if (parser.currentChar === 123) {
        let code = 0;
        let digits = 0;
        while ((CharTypes[advanceChar(parser)] & 64) !== 0) {
          code = code << 4 | toHex(parser.currentChar);
          if (code > 1114111)
            return -5;
          digits++;
        }
        if (digits === 0 || parser.currentChar < 1 || parser.currentChar !== 125) {
          return -4;
        }
        return code;
      } else {
        if ((CharTypes[ch] & 64) === 0)
          return -4;
        const ch2 = parser.source.charCodeAt(parser.index + 1);
        if ((CharTypes[ch2] & 64) === 0)
          return -4;
        const ch3 = parser.source.charCodeAt(parser.index + 2);
        if ((CharTypes[ch3] & 64) === 0)
          return -4;
        const ch4 = parser.source.charCodeAt(parser.index + 3);
        if ((CharTypes[ch4] & 64) === 0)
          return -4;
        parser.index += 3;
        parser.column += 3;
        parser.currentChar = parser.source.charCodeAt(parser.index);
        return toHex(ch) << 12 | toHex(ch2) << 8 | toHex(ch3) << 4 | toHex(ch4);
      }
    }
    case 56:
    case 57:
      if (isTemplate || context & 1)
        return -3;
      parser.flags |= 4096;
    default:
      return first;
  }
}
function handleStringError(parser, code, isTemplate) {
  switch (code) {
    case -1:
      return;
    case -2:
      parser.report(isTemplate ? 2 : 1);
    case -3:
      parser.report(isTemplate ? 3 : 14);
    case -4:
      parser.report(7);
    case -5:
      parser.report(104);
  }
}
function scanTemplate(parser, context) {
  const { index: start } = parser;
  let token = 67174409;
  let ret = "";
  let hasCarriageReturn = false;
  parser.templateEscapeError = void 0;
  let char = advanceChar(parser);
  while (char !== 96) {
    if (char === 36 && parser.source.charCodeAt(parser.index + 1) === 123) {
      advanceChar(parser);
      token = 67174408;
      break;
    } else if (char === 92) {
      char = advanceChar(parser);
      if (char === 13)
        hasCarriageReturn = true;
      if (char > 126 && char !== 8232 && char !== 8233) {
        ret += String.fromCodePoint(char);
      } else {
        const { index, line, column } = parser;
        const code = parseEscape(parser, context | 1, char, 1);
        if (code >= 0) {
          ret += String.fromCodePoint(code);
        } else if (code !== -1) {
          try {
            handleStringError(parser, code, 1);
          } catch (error) {
            parser.templateEscapeError = error;
          }
          parser.index = index;
          parser.line = line;
          parser.column = column;
          ret = null;
          char = scanBadTemplate(parser, char, () => {
            hasCarriageReturn = true;
          });
          if (char < 0)
            token = 67174408;
          break;
        }
      }
    } else if (parser.index < parser.end) {
      if (char === 13)
        hasCarriageReturn = true;
      if (char === 13 && parser.source.charCodeAt(parser.index + 1) === 10) {
        parser.currentChar = parser.source.charCodeAt(++parser.index);
      }
      if (char === 13)
        char = 10;
      if ((char & 83) < 3 && char === 10 || (char ^ 8232) <= 1) {
        parser.column = -1;
        parser.line++;
      }
      ret += String.fromCodePoint(char);
    }
    if (parser.index >= parser.end)
      parser.report(17);
    char = advanceChar(parser);
  }
  advanceChar(parser);
  parser.tokenValue = ret;
  const tokenRaw = parser.source.slice(start + 1, parser.index - (token === 67174409 ? 1 : 2));
  parser.tokenRaw = hasCarriageReturn ? tokenRaw.replaceAll(/\r\n?/g, "\n") : tokenRaw;
  return token;
}
function scanBadTemplate(parser, ch, onCarriageReturn) {
  while (ch !== 96) {
    if (ch === 92) {
      ch = advanceChar(parser);
    } else if (ch === 36) {
      const index = parser.index + 1;
      if (index < parser.end && parser.source.charCodeAt(index) === 123) {
        parser.index = index;
        parser.column++;
        return -ch;
      }
    }
    switch (ch) {
      case 13:
        onCarriageReturn();
        break;
      case 10:
      case 8232:
      case 8233:
        parser.column = -1;
        parser.line++;
    }
    if (parser.index >= parser.end)
      parser.report(17);
    ch = advanceChar(parser);
  }
  return ch;
}
function scanTemplateTail(parser, context) {
  if (parser.index >= parser.end)
    parser.report(0);
  parser.index--;
  parser.column--;
  return scanTemplate(parser, context);
}
function nextToken(parser, context) {
  parser.flags = (parser.flags | 1) ^ 1;
  parser.startIndex = parser.index;
  parser.startColumn = parser.column;
  parser.startLine = parser.line;
  parser.setToken(scanSingleToken(parser, context, 0));
}
function scanSingleToken(parser, context, state) {
  const isStartOfLine = parser.index === 0;
  const { source } = parser;
  while (parser.index < parser.end) {
    parser.tokenIndex = parser.index;
    parser.tokenColumn = parser.column;
    parser.tokenLine = parser.line;
    let char = parser.currentChar;
    if (char <= 126) {
      const token = TokenLookup[char];
      switch (token) {
        case 67174411:
        case 16:
        case 2162700:
        case 1074790415:
        case 69271571:
        case 20:
        case 21:
        case 1074790417:
        case 18:
        case 16842799:
        case 133:
        case 129:
          advanceChar(parser);
          return token;
        case 208897:
          return scanIdentifier(parser, context, 0);
        case 4096:
          return scanIdentifier(parser, context, 1);
        case 134283266:
          return scanNumber(parser, context, 16 | 128);
        case 134283267:
          return scanString(parser, context, char);
        case 132:
          return scanTemplate(parser, context);
        case 137:
          return scanUnicodeIdentifier(parser, context);
        case 131:
          return scanPrivateIdentifier(parser);
        case 128:
          while (advanceChar(parser) === 32 && parser.index + 1 < parser.end)
            ;
          break;
        case 130:
          state |= 1;
          scanNewLine(parser);
          break;
        case 136:
          consumeLineFeed(parser);
          state |= 1;
          break;
        case 8456256: {
          const ch = advanceChar(parser);
          if (parser.index < parser.end) {
            if (ch === 60) {
              if (parser.index < parser.end && advanceChar(parser) === 61) {
                advanceChar(parser);
                return 4194332;
              }
              return 8390978;
            } else if (ch === 61) {
              advanceChar(parser);
              return 8390718;
            }
            if (ch === 33) {
              const index = parser.index + 1;
              if (parser.options.webcompat && !(context & 2) && index + 1 < parser.end && source.charCodeAt(index) === 45 && source.charCodeAt(index + 1) == 45) {
                parser.column += 3;
                parser.currentChar = source.charCodeAt(parser.index += 3);
                state = skipSingleHTMLComment(parser, source, state, context, 2, parser.tokenStart);
                continue;
              }
              return 8456256;
            }
          }
          return 8456256;
        }
        case 1077936155: {
          advanceChar(parser);
          const ch = parser.currentChar;
          if (ch === 61) {
            if (advanceChar(parser) === 61) {
              advanceChar(parser);
              return 8390458;
            }
            return 8390460;
          }
          if (ch === 62) {
            advanceChar(parser);
            return 10;
          }
          return 1077936155;
        }
        case 16842798:
          if (advanceChar(parser) !== 61) {
            return 16842798;
          }
          if (advanceChar(parser) !== 61) {
            return 8390461;
          }
          advanceChar(parser);
          return 8390459;
        case 8391477:
          if (advanceChar(parser) !== 61)
            return 8391477;
          advanceChar(parser);
          return 4194340;
        case 8391476: {
          advanceChar(parser);
          if (parser.index >= parser.end)
            return 8391476;
          const ch = parser.currentChar;
          if (ch === 61) {
            advanceChar(parser);
            return 4194338;
          }
          if (ch !== 42)
            return 8391476;
          if (advanceChar(parser) !== 61)
            return 8391735;
          advanceChar(parser);
          return 4194335;
        }
        case 8389959:
          if (advanceChar(parser) !== 61)
            return 8389959;
          advanceChar(parser);
          return 4194341;
        case 25233968: {
          advanceChar(parser);
          const ch = parser.currentChar;
          if (ch === 43) {
            advanceChar(parser);
            return 33619993;
          }
          if (ch === 61) {
            advanceChar(parser);
            return 4194336;
          }
          return 25233968;
        }
        case 25233969: {
          advanceChar(parser);
          const ch = parser.currentChar;
          if (ch === 45) {
            advanceChar(parser);
            if (parser.currentChar === 62 && (state & 1 || isStartOfLine || parser.getToken() === 1048576 && parser.line > 1)) {
              if (!parser.options.webcompat)
                parser.report(114);
              advanceChar(parser);
              state = skipSingleHTMLComment(parser, source, state, context, 3, parser.tokenStart);
              continue;
            }
            return 33619994;
          }
          if (ch === 61) {
            advanceChar(parser);
            return 4194337;
          }
          return 25233969;
        }
        case 8457014: {
          advanceChar(parser);
          if (parser.index < parser.end) {
            const ch = parser.currentChar;
            if (ch === 47) {
              advanceChar(parser);
              state = skipSingleLineComment(parser, source, state, 0, parser.tokenStart);
              continue;
            }
            if (ch === 42) {
              advanceChar(parser);
              state = skipMultiLineComment(parser, source, state);
              continue;
            }
            if (context & 32) {
              return scanRegularExpression(parser);
            }
            if (ch === 61) {
              advanceChar(parser);
              return 4259875;
            }
          }
          return 8457014;
        }
        case 67108877: {
          const next = advanceChar(parser);
          if (next >= 48 && next <= 57)
            return scanNumber(parser, context, 64 | 16);
          if (next === 46) {
            const index = parser.index + 1;
            if (index < parser.end && source.charCodeAt(index) === 46) {
              parser.column += 2;
              parser.currentChar = source.charCodeAt(parser.index += 2);
              return 14;
            }
          }
          return 67108877;
        }
        case 8389702: {
          advanceChar(parser);
          const ch = parser.currentChar;
          if (ch === 124) {
            advanceChar(parser);
            if (parser.currentChar === 61) {
              advanceChar(parser);
              return 4718632;
            }
            return 8913465;
          }
          if (ch === 61) {
            advanceChar(parser);
            return 4194342;
          }
          return 8389702;
        }
        case 8390721: {
          advanceChar(parser);
          if (context & 1048576) {
            return 8390721;
          }
          const ch = parser.currentChar;
          if (ch === 61) {
            advanceChar(parser);
            return 8390719;
          }
          if (ch !== 62)
            return 8390721;
          advanceChar(parser);
          if (parser.index < parser.end) {
            const ch2 = parser.currentChar;
            if (ch2 === 62) {
              if (advanceChar(parser) === 61) {
                advanceChar(parser);
                return 4194334;
              }
              return 8390980;
            }
            if (ch2 === 61) {
              advanceChar(parser);
              return 4194333;
            }
          }
          return 8390979;
        }
        case 8390213: {
          advanceChar(parser);
          const ch = parser.currentChar;
          if (ch === 38) {
            advanceChar(parser);
            if (parser.currentChar === 61) {
              advanceChar(parser);
              return 4718633;
            }
            return 8913720;
          }
          if (ch === 61) {
            advanceChar(parser);
            return 4194343;
          }
          return 8390213;
        }
        case 22: {
          let ch = advanceChar(parser);
          if (ch === 63) {
            advanceChar(parser);
            if (parser.currentChar === 61) {
              advanceChar(parser);
              return 4718634;
            }
            return 276824446;
          }
          if (ch === 46) {
            const index = parser.index + 1;
            if (index < parser.end) {
              ch = source.charCodeAt(index);
              if (!(ch >= 48 && ch <= 57)) {
                advanceChar(parser);
                return 67108991;
              }
            }
          }
          return 22;
        }
      }
    } else {
      if ((char ^ 8232) <= 1) {
        state |= 1;
        scanNewLine(parser);
        continue;
      }
      const merged = consumePossibleSurrogatePair(parser);
      if (merged > 0)
        char = merged;
      if (isIDStart(char)) {
        parser.tokenValue = "";
        return scanIdentifierSlowCase(parser, context, 0, 0);
      }
      if (isExoticECMAScriptWhitespace(char)) {
        advanceChar(parser);
        continue;
      }
      parser.report(20, String.fromCodePoint(char));
    }
  }
  return 1048576;
}
function matchOrInsertSemicolon(parser, context) {
  if ((parser.flags & 1) === 0 && (parser.getToken() & 1048576) !== 1048576) {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
  if (!consumeOpt(parser, context, 1074790417)) {
    parser.options.onInsertedSemicolon?.(parser.startIndex);
  }
}
function isValidStrictMode(parser, index, tokenIndex, tokenValue) {
  if (index - tokenIndex < 13 && tokenValue === "use strict") {
    if ((parser.getToken() & 1048576) === 1048576 || parser.flags & 1) {
      return 1;
    }
  }
  return 0;
}
function optionalBit(parser, context, t) {
  if (parser.getToken() !== t)
    return 0;
  nextToken(parser, context);
  return 1;
}
function consumeOpt(parser, context, t) {
  if (parser.getToken() !== t)
    return false;
  nextToken(parser, context);
  return true;
}
function consume(parser, context, t) {
  if (parser.getToken() !== t)
    parser.report(25, KeywordDescTable[t & 255]);
  nextToken(parser, context);
}
function reinterpretToPattern(parser, node) {
  const rewritten = node;
  switch (node.type) {
    case "ArrayExpression": {
      rewritten.type = "ArrayPattern";
      const { elements } = node;
      for (let i = 0, n = elements.length; i < n; ++i) {
        const element = elements[i];
        if (element)
          reinterpretToPattern(parser, element);
      }
      return;
    }
    case "ObjectExpression": {
      rewritten.type = "ObjectPattern";
      const { properties } = node;
      for (let i = 0, n = properties.length; i < n; ++i) {
        reinterpretToPattern(parser, properties[i]);
      }
      return;
    }
    case "AssignmentExpression":
      rewritten.type = "AssignmentPattern";
      if (node.operator !== "=")
        parser.report(71);
      delete rewritten.operator;
      reinterpretToPattern(parser, node.left);
      return;
    case "Property":
      reinterpretToPattern(parser, node.value);
      return;
    case "SpreadElement":
      rewritten.type = "RestElement";
      reinterpretToPattern(parser, node.argument);
  }
}
function validateBindingIdentifier(parser, context, kind, t, skipEvalArgCheck) {
  if (context & 1) {
    if ((t & 36864) === 36864) {
      parser.report(120);
    }
    if (!skipEvalArgCheck && (t & 537079808) === 537079808) {
      parser.report(121);
    }
  }
  if ((t & 20480) === 20480 || t === -2147483527) {
    parser.report(102);
  }
  if (kind & (8 | 16) && (t & 255) === (241737 & 255)) {
    parser.report(100);
  }
  if (context & (2048 | 2) && t === 209006) {
    parser.report(112);
  }
  if (context & (1024 | 1) && t === 241771) {
    parser.report(97, "yield");
  }
}
function validateFunctionName(parser, context, t) {
  if (context & 1) {
    if ((t & 36864) === 36864) {
      parser.report(120);
    }
    if ((t & 537079808) === 537079808) {
      parser.report(121);
    }
    if (t === -2147483526) {
      parser.report(95);
    }
    if (t === -2147483527) {
      parser.report(95);
    }
  }
  if ((t & 20480) === 20480) {
    parser.report(102);
  }
  if (context & (2048 | 2) && (t & 2147483647) === 209006) {
    parser.report(112);
  }
  if (context & (1024 | 1) && (t & 2147483647) === 241771) {
    parser.report(97, "yield");
  }
}
function isStrictReservedWord(parser, context, t) {
  if ((t & 255) === (209006 & 255)) {
    if (context & (2048 | 2))
      parser.report(112);
    if ((parser.destructible & 128) === 0) {
      parser.firstAwaitLocation ??= { start: parser.tokenStart, end: parser.currentLocation };
    }
    parser.destructible |= 128;
  }
  if (t === 241771 && context & 1024)
    parser.report(97, "yield");
  return (t & 20480) === 20480 || (t & 36864) === 36864 || t == -2147483526;
}
function isPropertyWithPrivateFieldKey(expr) {
  return expr.type === "MemberExpression" && expr.property.type === "PrivateIdentifier";
}
function isValidLabel(parser, labels, name, isIterationStatement) {
  let isIterationLabelSet = 0;
  while (labels) {
    if (labels.names?.has(name)) {
      if (isIterationStatement && !isIterationLabelSet)
        parser.report(139, name);
      return 1;
    }
    isIterationLabelSet = labels.loop ? 1 : 0;
    labels = labels.parent;
  }
  return 0;
}
function validateAndDeclareLabel(parser, labels, name) {
  let set = labels;
  while (set) {
    if (set.names?.has(name))
      parser.report(138, name);
    set = set.parent;
  }
  (labels.names ??= /* @__PURE__ */ new Set()).add(name);
}
function isEqualTagName(elementName) {
  switch (elementName.type) {
    case "JSXIdentifier":
      return elementName.name;
    case "JSXNamespacedName":
      return isEqualTagName(elementName.namespace) + ":" + elementName.name.name;
    case "JSXMemberExpression":
      return isEqualTagName(elementName.object) + "." + isEqualTagName(elementName.property);
  }
}
function isValidIdentifier(context, t) {
  if (context & (1 | 1024)) {
    if (context & 2 && t === 209006)
      return false;
    if (context & 1024 && t === 241771)
      return false;
    if (context & 1)
      return (t & 12288) === 12288;
  }
  return (t & 12288) === 12288 || (t & 36864) === 36864;
}
function classifyIdentifier(parser, context, t) {
  if ((t & 537079808) === 537079808) {
    if (context & 1)
      parser.report(121);
    parser.flags |= 512;
  }
  if (context & 1 && (t & 255) === (241737 & 255)) {
    parser.report(99);
  }
  if (!isValidIdentifier(context, t))
    parser.report(0);
}
function decodeHTMLStrict(text) {
  return text.replaceAll(/&(?:[\da-zA-Z]+|#x[\da-fA-F]+|#\d+);/g, (key) => {
    if (key.charAt(1) === "#") {
      const secondChar = key.charAt(2);
      const codePoint = secondChar === "x" ? parseInt(key.slice(3), 16) : parseInt(key.slice(2), 10);
      return codePoint > 1114111 ? key : String.fromCodePoint(codePoint);
    }
    return entities.get(key.slice(1, -1)) ?? key;
  });
}
function scanJSXAttributeValue(parser, context) {
  parser.startIndex = parser.tokenIndex = parser.index;
  parser.startColumn = parser.tokenColumn = parser.column;
  parser.startLine = parser.tokenLine = parser.line;
  parser.setToken(CharTypes[parser.currentChar] & 8192 ? scanJSXString(parser) : scanSingleToken(parser, context, 0));
  return parser.getToken();
}
function scanJSXString(parser) {
  const quote = parser.currentChar;
  let char = advanceChar(parser);
  const start = parser.index;
  while (char !== quote) {
    if (parser.index >= parser.end)
      parser.report(16);
    if (char === 13) {
      if (parser.source.charCodeAt(parser.index + 1) === 10)
        advanceChar(parser);
      parser.column = -1;
      parser.line++;
    } else if (char === 10 || char === 8232 || char === 8233) {
      parser.column = -1;
      parser.line++;
    }
    char = advanceChar(parser);
  }
  if (char !== quote)
    parser.report(16);
  parser.tokenValue = decodeHTMLStrict(parser.source.slice(start, parser.index));
  advanceChar(parser);
  if (parser.options.raw)
    parser.tokenRaw = parser.source.slice(parser.tokenIndex, parser.index);
  return 134283267;
}
function nextJSXToken(parser) {
  parser.startIndex = parser.tokenIndex = parser.index;
  parser.startColumn = parser.tokenColumn = parser.column;
  parser.startLine = parser.tokenLine = parser.line;
  if (parser.index >= parser.end) {
    parser.setToken(1048576);
    return;
  }
  if (parser.currentChar === 60) {
    advanceChar(parser);
    parser.setToken(8456256);
    return;
  }
  if (parser.currentChar === 123) {
    advanceChar(parser);
    parser.setToken(2162700);
    return;
  }
  if (parser.currentChar === 125) {
    parser.report(180);
  }
  if (parser.currentChar === 62) {
    parser.report(181);
  }
  let hasCarriageReturn = false;
  while (parser.index < parser.end) {
    const char = parser.source.charCodeAt(parser.index);
    if (char === 13) {
      hasCarriageReturn = true;
      scanNewLine(parser);
    } else if (char === 10) {
      consumeLineFeed(parser);
    } else if (char === 8232 || char === 8233) {
      parser.flags |= 1;
      parser.currentChar = parser.source.charCodeAt(++parser.index);
      parser.column = 0;
      parser.line++;
    } else {
      advanceChar(parser);
    }
    if (CharTypes[parser.currentChar] & 16384)
      break;
  }
  if (parser.tokenIndex === parser.index)
    parser.report(0);
  const sourceSlice = parser.source.slice(parser.tokenIndex, parser.index);
  const raw = hasCarriageReturn ? sourceSlice.replaceAll("\r\n", "\n") : sourceSlice;
  if (parser.options.raw)
    parser.tokenRaw = raw;
  parser.tokenValue = decodeHTMLStrict(raw);
  parser.setToken(138);
}
function rescanJSXIdentifier(parser) {
  if (parser.getToken() & 143360) {
    const { index } = parser;
    let char = parser.currentChar;
    while (CharTypes[char] & (32768 | 2)) {
      char = advanceChar(parser);
    }
    parser.tokenValue += parser.source.slice(index, parser.index);
    parser.setToken(208897, true);
  }
  return parser.getToken();
}
function normalizeRanges(ranges) {
  if (!ranges)
    return void 0;
  if (ranges === true)
    return { start: true, end: true, range: true };
  return {
    start: ranges.start ?? false,
    end: ranges.end ?? false,
    range: ranges.range ?? false
  };
}
function normalizeOptions(rawOptions) {
  let { features: features2, next, ranges, module, sourceType, globalReturn, ...restOptions } = {
    validateRegex: true,
    features: 0,
    ...rawOptions
  };
  if (next) {
    features2 |= nextFeatures;
  }
  ranges = normalizeRanges(ranges);
  if (module && !sourceType) {
    sourceType = "module";
  }
  if (globalReturn && (!sourceType || sourceType === "script")) {
    sourceType = "commonjs";
  }
  const options = {
    ...restOptions,
    ranges,
    features: features2,
    sourceType
  };
  return options;
}
function createArrowHeadParsingScope(parser, context, value, tokenStart, tokenEnd) {
  const scope = parser.createScope().createChildScope(512);
  scope.addBlockName(context, value, 1, tokenStart, tokenEnd);
  return scope;
}
function pushComment(comments, options) {
  return function(type, value, start, end, loc) {
    const comment = {
      type,
      value
    };
    const { ranges } = options;
    if (ranges) {
      if (ranges.start)
        comment.start = start;
      if (ranges.end)
        comment.end = end;
      if (ranges.range)
        comment.range = [start, end];
    }
    if (options.loc) {
      comment.loc = loc;
    }
    comments.push(comment);
  };
}
function pushToken(tokens, options) {
  return function(type, start, end, loc) {
    const token = {
      token: type
    };
    const { ranges } = options;
    if (ranges) {
      if (ranges.start)
        token.start = start;
      if (ranges.end)
        token.end = end;
      if (ranges.range)
        token.range = [start, end];
    }
    if (options.loc) {
      token.loc = loc;
    }
    tokens.push(token);
  };
}
function parseSource(source, rawOptions = {}, context = 0) {
  const parser = new Parser(source, rawOptions);
  if (parser.options.sourceType === "module")
    context |= 2 | 1;
  if (parser.options.sourceType === "commonjs")
    context |= 4096 | 65536;
  if (parser.options.impliedStrict)
    context |= 1;
  skipHashBang(parser);
  const scope = parser.createScopeIfLexical();
  let body;
  let sourceType = "script";
  if (context & 2) {
    sourceType = "module";
    body = parseModuleItemList(parser, context | 8, scope);
    if (scope) {
      for (const name of parser.exportedBindings) {
        if (!scope.hasVariable(name))
          parser.report(150, name);
      }
    }
  } else {
    body = parseStatementList(parser, context | 8, scope);
  }
  return parser.finishNode({
    type: "Program",
    sourceType,
    body
  }, { index: 0, line: 1, column: 0 }, parser.currentLocation);
}
function parseStatementList(parser, context, scope) {
  nextToken(parser, context | 32 | 262144);
  const statements = [];
  while (parser.getToken() === 134283267) {
    const { index, tokenValue, tokenStart, tokenIndex } = parser;
    const token = parser.getToken();
    const expr = parseLiteral(parser, context);
    if (isValidStrictMode(parser, index, tokenIndex, tokenValue)) {
      context |= 1;
      if (parser.flags & 64) {
        throw new ParseError(parser.tokenStart, parser.currentLocation, 9);
      }
      if (parser.flags & 4096) {
        throw new ParseError(parser.tokenStart, parser.currentLocation, 15);
      }
    }
    statements.push(parseDirective(parser, context, expr, token, tokenStart));
  }
  while (parser.getToken() !== 1048576) {
    statements.push(parseStatementListItem(parser, context, scope, void 0, {}, 4));
  }
  return statements;
}
function parseModuleItemList(parser, context, scope) {
  nextToken(parser, context | 32);
  const statements = [];
  while (parser.getToken() === 134283267) {
    const { tokenStart } = parser;
    const token = parser.getToken();
    statements.push(parseDirective(parser, context, parseLiteral(parser, context), token, tokenStart));
  }
  while (parser.getToken() !== 1048576) {
    statements.push(parseModuleItem(parser, context, scope));
  }
  return statements;
}
function parseModuleItem(parser, context, scope) {
  if (parser.getToken() === 133) {
    Object.assign(parser.leadingDecorators, {
      start: parser.tokenStart,
      decorators: parseDecorators(parser, context, void 0)
    });
  }
  let moduleItem;
  switch (parser.getToken()) {
    case 20564:
      moduleItem = parseExportDeclaration(parser, context, scope);
      break;
    case 86106:
      if (parser.leadingDecorators.decorators.length) {
        parser.report(172);
      }
      moduleItem = parseImportDeclaration(parser, context, scope);
      break;
    default:
      moduleItem = parseStatementListItem(parser, context, scope, void 0, {}, 4);
  }
  return moduleItem;
}
function parseStatementListItem(parser, context, scope, privateScope, labels, origin = 2) {
  const start = parser.tokenStart;
  if (parser.leadingDecorators.decorators.length && parser.getToken() !== 86094) {
    parser.report(172);
  }
  switch (parser.getToken()) {
    case 86104:
      return parseFunctionDeclaration(parser, context, scope, privateScope, 1, 0, 0, start, origin);
    case 133:
      if (!(parser.features & 1)) {
        parser.report(30, "@");
      }
    case 86094:
      return parseClassDeclaration(parser, context, scope, privateScope, 0);
    case 86090:
      return parseLexicalDeclaration(parser, context, scope, privateScope, 16);
    case 241737:
      return parseLetIdentOrVarDeclarationStatement(parser, context, scope, privateScope, labels, origin);
    case 209013:
      return parseUsingDeclarationOrExpressionStatement(parser, context, scope, privateScope, labels, origin);
    case 209006:
      if ((context & 2048 || context & 2 && context & 8) && nextTokenIsUsingOnSameLine(parser)) {
        return parseAwaitUsingDeclarationOrExpressionStatement(parser, context, scope, privateScope, labels, origin);
      }
      return parseStatement(parser, context, scope, privateScope, labels, 1, origin);
    case 20564:
      parser.report(103, "export");
    case 86106:
      nextToken(parser, context);
      switch (parser.getToken()) {
        case 67174411:
          return parseImportCallDeclaration(parser, context, privateScope, start);
        case 67108877:
          return parseImportMetaDeclaration(parser, context, start);
        default:
          parser.report(103, "import");
      }
    case 209005:
      return parseAsyncArrowOrAsyncFunctionDeclaration(parser, context, scope, privateScope, labels, 1, 1, origin);
    default:
      return parseStatement(parser, context, scope, privateScope, labels, 1, origin);
  }
}
function parseStatement(parser, context, scope, privateScope, labels, allowFuncDecl, origin = 0) {
  switch (parser.getToken()) {
    case 86088:
      return parseVariableStatement(parser, context, scope, privateScope);
    case 20572:
      return parseReturnStatement(parser, context, privateScope);
    case 20569:
      return parseIfStatement(parser, context, scope, privateScope, labels);
    case 20567:
      return parseForStatement(parser, context, scope, privateScope, labels);
    case 20562:
      return parseDoWhileStatement(parser, context, scope, privateScope, labels);
    case 20578:
      return parseWhileStatement(parser, context, scope, privateScope, labels);
    case 86110:
      return parseSwitchStatement(parser, context, scope, privateScope, labels);
    case 1074790417:
      return parseEmptyStatement(parser, context);
    case 2162700:
      return parseBlock(parser, context, scope?.createChildScope(), privateScope, labels, parser.tokenStart);
    case 86112:
      return parseThrowStatement(parser, context, privateScope);
    case 20555:
      return parseBreakStatement(parser, context, labels);
    case 20559:
      return parseContinueStatement(parser, context, labels);
    case 20577:
      return parseTryStatement(parser, context, scope, privateScope, labels);
    case 20579:
      return parseWithStatement(parser, context, scope, privateScope, labels);
    case 20560:
      return parseDebuggerStatement(parser, context);
    case 209005:
      return parseAsyncArrowOrAsyncFunctionDeclaration(parser, context, scope, privateScope, labels, 0, allowFuncDecl, origin);
    case 20557:
      parser.report(164);
    case 20566:
      parser.report(165);
    case 86104:
      parser.report(context & 1 ? 76 : !parser.options.webcompat ? 78 : 77);
    case 86094:
      parser.report(79);
    default:
      return parseExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, allowFuncDecl, origin);
  }
}
function parseExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, allowFuncDecl, origin) {
  const { tokenValue, tokenStart } = parser;
  const token = parser.getToken();
  let expr;
  switch (token) {
    case 241737:
      expr = parseIdentifier(parser, context);
      if (context & 1)
        parser.report(85);
      if (parser.getToken() === 69271571)
        parser.report(84);
      break;
    default:
      expr = parsePrimaryExpression(parser, context, privateScope, 2, 0, 1, 0, 1, parser.tokenStart, 1, 1);
  }
  return finishExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, allowFuncDecl, expr, token, tokenValue, tokenStart, origin);
}
function finishExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, allowFuncDecl, initialExpression, token, tokenValue, tokenStart, origin) {
  if (token & 143360 && parser.getToken() === 21) {
    return parseLabelledStatement(parser, context, scope, privateScope, labels, tokenValue, initialExpression, token, allowFuncDecl, tokenStart, origin);
  }
  let expression = parseMemberOrUpdateExpression(parser, context, privateScope, initialExpression, 0, 0, tokenStart);
  expression = parseAssignmentExpression(parser, context, privateScope, 0, 0, tokenStart, expression);
  if (parser.getToken() === 18) {
    expression = parseSequenceExpression(parser, context, privateScope, 0, tokenStart, expression);
  }
  return parseExpressionStatement(parser, context, expression, tokenStart);
}
function parseBlock(parser, context, scope, privateScope, labels, start = parser.tokenStart, type = "BlockStatement") {
  const body = [];
  consume(parser, context | 32, 2162700);
  while (parser.getToken() !== 1074790415) {
    body.push(parseStatementListItem(parser, context, scope, privateScope, { parent: labels }));
  }
  consume(parser, context | 32, 1074790415);
  return parser.finishNode({
    type,
    body
  }, start);
}
function parseReturnStatement(parser, context, privateScope) {
  if ((context & 4096) === 0)
    parser.report(92);
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  const argument = parser.flags & 1 || parser.getToken() & 1048576 ? null : parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "ReturnStatement",
    argument
  }, start);
}
function parseExpressionStatement(parser, context, expression, start) {
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "ExpressionStatement",
    expression
  }, start);
}
function parseLabelledStatement(parser, context, scope, privateScope, labels, value, expr, token, allowFuncDecl, start, origin) {
  validateBindingIdentifier(parser, context, 0, token, 1);
  validateAndDeclareLabel(parser, labels, value);
  nextToken(parser, context | 32);
  const body = allowFuncDecl && (context & 1) === 0 && parser.options.webcompat && parser.getToken() === 86104 ? parseFunctionDeclaration(parser, context, scope?.createChildScope(), privateScope, 0, 0, 0, parser.tokenStart, origin) : parseStatement(parser, context, scope, privateScope, labels, allowFuncDecl, origin);
  return parser.finishNode({
    type: "LabeledStatement",
    label: expr,
    body
  }, start);
}
function parseAsyncArrowOrAsyncFunctionDeclaration(parser, context, scope, privateScope, labels, allowAsyncFuncDecl, allowFuncDecl, origin) {
  const { tokenValue, tokenStart: start } = parser;
  const token = parser.getToken();
  let expr = parseIdentifier(parser, context);
  if (parser.getToken() === 21) {
    return parseLabelledStatement(parser, context, scope, privateScope, labels, tokenValue, expr, token, allowFuncDecl, start, origin);
  }
  const asyncNewLine = parser.flags & 1;
  if (!asyncNewLine) {
    if (parser.getToken() === 86104) {
      if (!allowAsyncFuncDecl)
        parser.report(125);
      return parseFunctionDeclaration(parser, context, scope, privateScope, 1, 0, 1, start, origin);
    }
    if (isValidIdentifier(context, parser.getToken())) {
      expr = parseAsyncArrowAfterIdent(parser, context, privateScope, 1, start);
      if (parser.getToken() === 18)
        expr = parseSequenceExpression(parser, context, privateScope, 0, start, expr);
      return parseExpressionStatement(parser, context, expr, start);
    }
  }
  if (parser.getToken() === 67174411) {
    expr = parseAsyncArrowOrCallExpression(parser, context, privateScope, expr, 1, 1, asyncNewLine, start);
  } else {
    if (parser.getToken() === 10) {
      classifyIdentifier(parser, context, token);
      if ((token & 36864) === 36864) {
        parser.flags |= 256;
      }
      expr = parseArrowFromIdentifier(parser, context | 2048, privateScope, parser.tokenValue, expr, 0, 1, 0, start);
    } else {
      parser.assignable = 1;
    }
  }
  expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 0, start);
  expr = parseAssignmentExpression(parser, context, privateScope, 0, 0, start, expr);
  parser.assignable = 1;
  if (parser.getToken() === 18) {
    expr = parseSequenceExpression(parser, context, privateScope, 0, start, expr);
  }
  return parseExpressionStatement(parser, context, expr, start);
}
function parseDirective(parser, context, expression, token, start) {
  const endIndex = parser.startIndex;
  if (token !== 1074790417) {
    parser.assignable = 2;
    expression = parseMemberOrUpdateExpression(parser, context, void 0, expression, 0, 0, start);
    if (parser.getToken() !== 1074790417) {
      expression = parseAssignmentExpression(parser, context, void 0, 0, 0, start, expression);
      if (parser.getToken() === 18) {
        expression = parseSequenceExpression(parser, context, void 0, 0, start, expression);
      }
    }
    matchOrInsertSemicolon(parser, context | 32);
  }
  const node = {
    type: "ExpressionStatement",
    expression
  };
  if (expression.type === "Literal" && typeof expression.value === "string") {
    node.directive = parser.source.slice(start.index + 1, endIndex - 1);
  }
  return parser.finishNode(node, start);
}
function parseEmptyStatement(parser, context) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  return parser.finishNode({
    type: "EmptyStatement"
  }, start);
}
function parseThrowStatement(parser, context, privateScope) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  if (parser.flags & 1)
    parser.report(90);
  const argument = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "ThrowStatement",
    argument
  }, start);
}
function parseIfStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  consume(parser, context | 32, 67174411);
  parser.assignable = 1;
  const test = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 16);
  const consequent = parseConsequentOrAlternative(parser, context, scope, privateScope, labels);
  let alternate = null;
  if (parser.getToken() === 20563) {
    nextToken(parser, context | 32);
    alternate = parseConsequentOrAlternative(parser, context, scope, privateScope, labels);
  }
  return parser.finishNode({
    type: "IfStatement",
    test,
    consequent,
    alternate
  }, start);
}
function parseConsequentOrAlternative(parser, context, scope, privateScope, labels) {
  const { tokenStart } = parser;
  return context & 1 || !parser.options.webcompat || parser.getToken() !== 86104 ? parseStatement(parser, context, scope, privateScope, { parent: labels }, 0) : parseFunctionDeclaration(parser, context, scope?.createChildScope(), privateScope, 0, 0, 0, tokenStart);
}
function parseSwitchStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  consume(parser, context | 32, 67174411);
  const discriminant = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context, 16);
  consume(parser, context, 2162700);
  const cases = [];
  let seenDefault = 0;
  scope = scope?.createChildScope(8);
  while (parser.getToken() !== 1074790415) {
    const { tokenStart } = parser;
    let test = null;
    const consequent = [];
    if (consumeOpt(parser, context | 32, 20556)) {
      test = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
    } else {
      consume(parser, context | 32, 20561);
      if (seenDefault)
        parser.report(89);
      seenDefault = 1;
    }
    consume(parser, context | 32, 21);
    while (parser.getToken() !== 20556 && parser.getToken() !== 1074790415 && parser.getToken() !== 20561) {
      const statement = parseStatementListItem(parser, context | 4, scope, privateScope, {
        parent: labels
      });
      if (statement.type === "VariableDeclaration" && (statement.kind === "using" || statement.kind === "await using")) {
        parser.report(30, statement.kind);
      }
      consequent.push(statement);
    }
    cases.push(parser.finishNode({
      type: "SwitchCase",
      test,
      consequent
    }, tokenStart));
  }
  consume(parser, context | 32, 1074790415);
  return parser.finishNode({
    type: "SwitchStatement",
    discriminant,
    cases
  }, start);
}
function parseWhileStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  consume(parser, context | 32, 67174411);
  const test = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 16);
  const body = parseIterationStatementBody(parser, context, scope, privateScope, labels);
  return parser.finishNode({
    type: "WhileStatement",
    test,
    body
  }, start);
}
function parseIterationStatementBody(parser, context, scope, privateScope, labels) {
  return parseStatement(parser, (context | 131072) ^ 131072 | 128, scope, privateScope, { loop: 1, parent: labels }, 0);
}
function parseContinueStatement(parser, context, labels) {
  if ((context & 128) === 0)
    parser.report(68);
  const start = parser.tokenStart;
  nextToken(parser, context);
  let label = null;
  if ((parser.flags & 1) === 0 && parser.getToken() & 143360) {
    const { tokenValue } = parser;
    if (!isValidLabel(parser, labels, tokenValue, 1))
      parser.report(140, tokenValue);
    label = parseIdentifier(parser, context | 32);
  }
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "ContinueStatement",
    label
  }, start);
}
function parseBreakStatement(parser, context, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  let label = null;
  if ((parser.flags & 1) === 0 && parser.getToken() & 143360) {
    const { tokenValue } = parser;
    if (!isValidLabel(parser, labels, tokenValue, 0))
      parser.report(140, tokenValue);
    label = parseIdentifier(parser, context | 32);
  } else if ((context & (4 | 128)) === 0) {
    parser.report(69);
  }
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "BreakStatement",
    label
  }, start);
}
function parseWithStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  if (context & 1)
    parser.report(91);
  consume(parser, context | 32, 67174411);
  const object = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 16);
  const body = parseStatement(parser, context, scope, privateScope, { parent: labels }, 0, 2);
  return parser.finishNode({
    type: "WithStatement",
    object,
    body
  }, start);
}
function parseDebuggerStatement(parser, context) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "DebuggerStatement"
  }, start);
}
function parseTryStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  const firstScope = scope?.createChildScope(16);
  const block = parseBlock(parser, context, firstScope, privateScope, { parent: labels });
  const { tokenStart } = parser;
  const handler = consumeOpt(parser, context | 32, 20557) ? parseCatchBlock(parser, context, scope, privateScope, labels, tokenStart) : null;
  let finalizer = null;
  if (parser.getToken() === 20566) {
    nextToken(parser, context | 32);
    const finalizerScope = scope?.createChildScope(4);
    const block2 = parseBlock(parser, context, finalizerScope, privateScope, { parent: labels });
    finalizer = block2;
  }
  if (!handler && !finalizer) {
    parser.report(88);
  }
  return parser.finishNode({
    type: "TryStatement",
    block,
    handler,
    finalizer
  }, start);
}
function parseCatchBlock(parser, context, scope, privateScope, labels, start) {
  let param = null;
  if (consumeOpt(parser, context, 67174411)) {
    scope = scope?.createChildScope(4);
    param = parseBindingPattern(parser, context, scope, privateScope, (parser.getToken() & 2097152) === 2097152 ? 256 : 512);
    if (parser.getToken() === 18) {
      parser.report(86);
    } else if (parser.getToken() === 1077936155) {
      parser.report(87);
    }
    consume(parser, context | 32, 16);
  }
  const additionalScope = scope?.createChildScope(32);
  const body = parseBlock(parser, context, additionalScope, privateScope, { parent: labels });
  return parser.finishNode({
    type: "CatchClause",
    param,
    body
  }, start);
}
function parseStaticBlock(parser, context, scope, privateScope, start) {
  scope = scope?.createChildScope();
  const ctorContext = 512 | 4096 | 1024 | 4 | 128 | 32768;
  context = (context | ctorContext) ^ ctorContext | 256 | 2048 | 524288 | 65536;
  return parseBlock(parser, context, scope, privateScope, {}, start, "StaticBlock");
}
function parseDoWhileStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  const body = parseIterationStatementBody(parser, context, scope, privateScope, labels);
  consume(parser, context, 20578);
  consume(parser, context | 32, 67174411);
  const test = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 16);
  consumeOpt(parser, context | 32, 1074790417);
  return parser.finishNode({
    type: "DoWhileStatement",
    body,
    test
  }, start);
}
function parseLetIdentOrVarDeclarationStatement(parser, context, scope, privateScope, labels, origin) {
  const { tokenValue, tokenStart, currentLocation } = parser;
  const token = parser.getToken();
  let expr = parseIdentifier(parser, context);
  if (parser.getToken() & (143360 | 2097152) && (parser.getToken() & 20480) !== 20480) {
    const declarations = parseVariableDeclarationList(parser, context, scope, privateScope, 8);
    matchOrInsertSemicolon(parser, context | 32);
    return parser.finishNode({
      type: "VariableDeclaration",
      kind: "let",
      declarations
    }, tokenStart);
  }
  parser.assignable = 1;
  if (context & 1)
    parser.report(85);
  if (parser.getToken() === 21) {
    return parseLabelledStatement(parser, context, scope, privateScope, labels, tokenValue, expr, token, 1, tokenStart, origin);
  }
  if (parser.getToken() === 10) {
    let scope2 = void 0;
    if (parser.options.lexical)
      scope2 = createArrowHeadParsingScope(parser, context, tokenValue, tokenStart, currentLocation);
    parser.flags = (parser.flags | 128) ^ 128;
    expr = parseArrowFunctionExpression(parser, context, scope2, privateScope, [expr], 0, tokenStart);
  } else {
    expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 0, tokenStart);
    expr = parseAssignmentExpression(parser, context, privateScope, 0, 0, tokenStart, expr);
  }
  if (parser.getToken() === 18) {
    expr = parseSequenceExpression(parser, context, privateScope, 0, tokenStart, expr);
  }
  return parseExpressionStatement(parser, context, expr, tokenStart);
}
function nextTokenIsUsingOnSameLine(parser) {
  const { index: parserIndex, source } = parser;
  let index = parserIndex;
  while (index < parser.end) {
    const char = source.charCodeAt(index);
    if (char === 10 || char === 13 || char === 8232 || char === 8233)
      return false;
    if (/\s/u.test(source[index])) {
      index++;
      continue;
    }
    if (char === 47 && source.charCodeAt(index + 1) === 42) {
      index += 2;
      while (index < parser.end) {
        const commentChar = source.charCodeAt(index);
        if (commentChar === 10 || commentChar === 13 || commentChar === 8232 || commentChar === 8233) {
          return false;
        }
        if (commentChar === 42 && source.charCodeAt(index + 1) === 47) {
          index += 2;
          break;
        }
        index++;
      }
      continue;
    }
    break;
  }
  if (source.slice(index, index + 5) !== "using")
    return false;
  const following = source.codePointAt(index + 5);
  return following === void 0 || following !== 92 && !isIdentifierPart(following);
}
function isResourceBindingStart(token) {
  return ((token & 143360) === 143360 || (token & 36864) === 36864) && (token & 20480) !== 20480;
}
function parseUsingDeclarationOrExpressionStatement(parser, context, scope, privateScope, labels, origin) {
  const { tokenStart, tokenValue, currentLocation } = parser;
  const token = parser.getToken();
  const expression = parseIdentifier(parser, context);
  if ((parser.flags & 1) === 0 && isResourceBindingStart(parser.getToken())) {
    if (origin & 4 && context & 8 && (context & 2) === 0 && (context & 4096) === 0) {
      parser.report(30, KeywordDescTable[parser.getToken() & 255]);
    }
    return parseLexicalDeclaration(parser, context, scope, privateScope, 16, origin, "using", tokenStart, 1);
  }
  parser.assignable = 1;
  if (parser.getToken() === 10) {
    let arrowScope = void 0;
    if (parser.options.lexical)
      arrowScope = createArrowHeadParsingScope(parser, context, tokenValue, tokenStart, currentLocation);
    parser.flags = (parser.flags | 128) ^ 128;
    const arrow = parseArrowFunctionExpression(parser, context, arrowScope, privateScope, [expression], 0, tokenStart);
    return parseExpressionStatement(parser, context, arrow, tokenStart);
  }
  return finishExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, 1, expression, token, tokenValue, tokenStart, origin);
}
function parseAwaitUsingDeclarationOrExpressionStatement(parser, context, scope, privateScope, labels, origin) {
  const start = parser.tokenStart;
  if (context & 524288)
    parser.report(179);
  nextToken(parser, context | 32);
  let argument;
  if ((parser.flags & 1) === 0 && parser.getToken() === 209013) {
    const usingStart = parser.tokenStart;
    const usingIdentifier = parseIdentifier(parser, context);
    if ((parser.flags & 1) === 0 && isResourceBindingStart(parser.getToken())) {
      return parseLexicalDeclaration(parser, context, scope, privateScope, 16, origin, "await using", start, 1);
    }
    argument = parseMemberOrUpdateExpression(parser, context, privateScope, usingIdentifier, 0, 0, usingStart);
  } else {
    argument = parseLeftHandSideExpression(parser, context, privateScope, 0, 0, 1);
  }
  if (parser.getToken() === 8391735)
    parser.report(33);
  parser.assignable = 2;
  const expression = parser.finishNode({
    type: "AwaitExpression",
    argument
  }, start);
  return finishExpressionOrLabelledStatement(parser, context, scope, privateScope, labels, 0, expression, 1048576, "", start, origin);
}
function parseLexicalDeclaration(parser, context, scope, privateScope, kind, origin = 0, declarationKind, declarationStart = parser.tokenStart, keywordConsumed = 0) {
  const start = declarationStart;
  if (!keywordConsumed)
    nextToken(parser, context);
  const declarations = parseVariableDeclarationList(parser, context, scope, privateScope, kind, origin, declarationKind);
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "VariableDeclaration",
    kind: declarationKind ?? (kind & 8 ? "let" : "const"),
    declarations
  }, start);
}
function parseVariableStatement(parser, context, scope, privateScope, origin = 0) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  const declarations = parseVariableDeclarationList(parser, context, scope, privateScope, 4, origin);
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode({
    type: "VariableDeclaration",
    kind: "var",
    declarations
  }, start);
}
function parseVariableDeclarationList(parser, context, scope, privateScope, kind, origin = 0, declarationKind) {
  let bindingCount = 1;
  const firstDeclaration = parseVariableDeclaration(parser, context, scope, privateScope, kind, origin, declarationKind);
  const list = [firstDeclaration];
  const resourceNames = declarationKind && parser.options.lexical ? /* @__PURE__ */ new Set([firstDeclaration.id.name]) : void 0;
  while (consumeOpt(parser, context, 18)) {
    bindingCount++;
    const declaration = parseVariableDeclaration(parser, context, scope, privateScope, kind, origin, declarationKind);
    if (resourceNames) {
      const { name } = declaration.id;
      if (resourceNames.has(name))
        parser.report(147, name);
      resourceNames.add(name);
    }
    list.push(declaration);
  }
  if (bindingCount > 1 && origin & 32 && parser.getToken() & 262144) {
    parser.report(61, KeywordDescTable[parser.getToken() & 255]);
  }
  return list;
}
function parseVariableDeclaration(parser, context, scope, privateScope, kind, origin, declarationKind) {
  const { tokenStart } = parser;
  const token = parser.getToken();
  let init = null;
  if (declarationKind && (token & 2097152) === 2097152) {
    parser.report(50);
  }
  const id = parseBindingPattern(parser, context, scope, privateScope, kind, origin);
  if (parser.getToken() === 1077936155) {
    nextToken(parser, context | 32);
    init = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart, origin);
    if (origin & 32) {
      if (parser.getToken() === 471156 || parser.getToken() === 8673330 && (token & 2097152 || (kind & 4) === 0 || context & 1 || !parser.options.webcompat)) {
        throw new ParseError(tokenStart, parser.currentLocation, 60, parser.getToken() === 471156 ? "of" : "in");
      }
    }
  } else if ((kind & 16 || (token & 2097152) > 0) && (parser.getToken() & 262144) !== 262144) {
    parser.report(59, declarationKind ?? (kind & 16 ? "const" : "destructuring"));
  }
  return parser.finishNode({
    type: "VariableDeclarator",
    id,
    init
  }, tokenStart);
}
function parseForStatement(parser, context, scope, privateScope, labels) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  if (context & 524288 && parser.getToken() === 209006) {
    parser.report(179);
  }
  const forAwait = ((context & 2048) > 0 || (context & 2) > 0 && (context & 8) > 0) && consumeOpt(parser, context, 209006);
  consume(parser, context | 32, 67174411);
  scope = scope?.createChildScope(1);
  let test = null;
  let update = null;
  let destructible = 0;
  let init = null;
  let isVarDecl = parser.getToken() === 86088 || parser.getToken() === 241737 || parser.getToken() === 86090 || parser.getToken() === 209013;
  let resourceDeclarationKind;
  let consumedForOfDelimiter = false;
  let right;
  const { tokenStart } = parser;
  const token = parser.getToken();
  if (isVarDecl) {
    if (token === 241737) {
      init = parseIdentifier(parser, context);
      if (parser.getToken() & (143360 | 2097152) && (parser.getToken() & 20480) !== 20480) {
        init = parser.finishNode({
          type: "VariableDeclaration",
          kind: "let",
          declarations: parseVariableDeclarationList(parser, context | 131072, scope, privateScope, 8, 32)
        }, tokenStart);
        parser.assignable = 1;
      } else if (context & 1) {
        parser.report(67);
      } else {
        isVarDecl = false;
        parser.assignable = 1;
        init = parseMemberOrUpdateExpression(parser, context, privateScope, init, 0, 0, tokenStart);
        if (parser.getToken() === 471156)
          parser.report(117);
      }
    } else if (token === 209013) {
      const usingIdentifier = parseIdentifier(parser, context);
      if ((parser.flags & 1) !== 0 || !isResourceBindingStart(parser.getToken())) {
        isVarDecl = false;
        parser.assignable = 1;
        init = parseMemberOrUpdateExpression(parser, context, privateScope, usingIdentifier, 0, 0, tokenStart);
      } else if (parser.getToken() === 471156) {
        const ofStart = parser.tokenStart;
        const ofEnd = parser.currentLocation;
        const ofToken = parser.getToken();
        const ofValue = parser.tokenValue;
        const ofIdentifier = parseIdentifier(parser, context);
        if (parser.getToken() !== 1077936155 && parser.getToken() !== 8673330 && parser.getToken() !== 1074790417 && parser.getToken() !== 18) {
          isVarDecl = false;
          consumedForOfDelimiter = true;
          parser.assignable = 1;
          init = usingIdentifier;
        } else {
          resourceDeclarationKind = "using";
          validateBindingIdentifier(parser, context, 16, ofToken, 0);
          scope?.addBlockName(context, ofValue, 16, ofStart, ofEnd, 32);
          let declarationInitializer = null;
          if (parser.getToken() === 1077936155) {
            nextToken(parser, context | 32);
            declarationInitializer = parseExpression(parser, context | 131072, privateScope, 1, 0, parser.tokenStart);
            if ((parser.getToken() & 262144) === 262144) {
              throw new ParseError(ofStart, parser.currentLocation, 60, parser.getToken() === 471156 ? "of" : "in");
            }
          } else if (parser.getToken() !== 8673330) {
            parser.report(59, resourceDeclarationKind);
          }
          const declarations = [
            parser.finishNode({
              type: "VariableDeclarator",
              id: ofIdentifier,
              init: declarationInitializer
            }, ofStart)
          ];
          const resourceNames = parser.options.lexical ? /* @__PURE__ */ new Set([ofValue]) : void 0;
          while (consumeOpt(parser, context | 131072, 18)) {
            const declaration = parseVariableDeclaration(parser, context | 131072, scope, privateScope, 16, 32, resourceDeclarationKind);
            if (resourceNames) {
              const { name } = declaration.id;
              if (resourceNames.has(name))
                parser.report(147, name);
              resourceNames.add(name);
            }
            declarations.push(declaration);
          }
          if (declarations.length > 1 && parser.getToken() & 262144) {
            parser.report(61, KeywordDescTable[parser.getToken() & 255]);
          }
          init = parser.finishNode({
            type: "VariableDeclaration",
            kind: resourceDeclarationKind,
            declarations
          }, tokenStart);
          parser.assignable = 1;
        }
      } else {
        resourceDeclarationKind = "using";
        init = parser.finishNode({
          type: "VariableDeclaration",
          kind: resourceDeclarationKind,
          declarations: parseVariableDeclarationList(parser, context | 131072, scope, privateScope, 16, 32, resourceDeclarationKind)
        }, tokenStart);
        parser.assignable = 1;
      }
    } else {
      nextToken(parser, context);
      init = parser.finishNode(token === 86088 ? {
        type: "VariableDeclaration",
        kind: "var",
        declarations: parseVariableDeclarationList(parser, context | 131072, scope, privateScope, 4, 32)
      } : {
        type: "VariableDeclaration",
        kind: "const",
        declarations: parseVariableDeclarationList(parser, context | 131072, scope, privateScope, 16, 32)
      }, tokenStart);
      parser.assignable = 1;
    }
  } else if (token === 209006 && (context & 2048 || context & 2 && context & 8)) {
    if (context & 524288)
      parser.report(179);
    nextToken(parser, context | 32);
    let awaitArgument;
    if ((parser.flags & 1) === 0 && parser.getToken() === 209013) {
      const usingStart = parser.tokenStart;
      const usingIdentifier = parseIdentifier(parser, context);
      if ((parser.flags & 1) === 0 && isResourceBindingStart(parser.getToken())) {
        resourceDeclarationKind = "await using";
        isVarDecl = true;
        init = parser.finishNode({
          type: "VariableDeclaration",
          kind: resourceDeclarationKind,
          declarations: parseVariableDeclarationList(parser, context | 131072, scope, privateScope, 16, 32, resourceDeclarationKind)
        }, tokenStart);
        parser.assignable = 1;
      } else {
        awaitArgument = parseMemberOrUpdateExpression(parser, context, privateScope, usingIdentifier, 0, 0, usingStart);
      }
    } else {
      awaitArgument = parseLeftHandSideExpression(parser, context, privateScope, 0, 0, 1);
    }
    if (!isVarDecl) {
      if (parser.getToken() === 8391735)
        parser.report(33);
      parser.assignable = 2;
      init = parser.finishNode({
        type: "AwaitExpression",
        argument: awaitArgument
      }, tokenStart);
    }
  } else if (forAwait && token === 209005) {
    const asyncIdentifier = parseIdentifier(parser, context);
    parser.assignable = 1;
    init = parseMemberOrUpdateExpression(parser, context | 131072, privateScope, asyncIdentifier, 0, 0, tokenStart);
  } else if (token === 1074790417) {
    if (forAwait)
      parser.report(82);
  } else if ((token & 2097152) === 2097152) {
    const patternStart = parser.tokenStart;
    init = token === 2162700 ? parseObjectLiteralOrPattern(parser, context, void 0, privateScope, 1, 0, 0, 2, 32) : parseArrayExpressionOrPattern(parser, context, void 0, privateScope, 1, 0, 0, 2, 32);
    destructible = parser.destructible;
    if (destructible & 64) {
      parser.report(63);
    }
    parser.assignable = destructible & 16 ? 2 : 1;
    init = parseMemberOrUpdateExpression(parser, context | 131072, privateScope, init, 0, 0, patternStart);
  } else {
    init = parseLeftHandSideExpression(parser, context | 131072, privateScope, 1, 0, 1);
  }
  if (consumedForOfDelimiter || (parser.getToken() & 262144) === 262144) {
    if (consumedForOfDelimiter || parser.getToken() === 471156) {
      if (parser.assignable & 2)
        parser.report(80, forAwait ? "await" : "of");
      reinterpretToPattern(parser, init);
      if (!consumedForOfDelimiter)
        nextToken(parser, context | 32);
      right = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
      consume(parser, context | 32, 16);
      const body3 = parseIterationStatementBody(parser, context, scope, privateScope, labels);
      return parser.finishNode({
        type: "ForOfStatement",
        left: init,
        right,
        body: body3,
        await: forAwait
      }, start);
    }
    if (resourceDeclarationKind)
      parser.report(30, "in");
    if (parser.assignable & 2)
      parser.report(80, "in");
    reinterpretToPattern(parser, init);
    nextToken(parser, context | 32);
    if (forAwait)
      parser.report(82);
    right = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
    consume(parser, context | 32, 16);
    const body2 = parseIterationStatementBody(parser, context, scope, privateScope, labels);
    return parser.finishNode({
      type: "ForInStatement",
      body: body2,
      left: init,
      right
    }, start);
  }
  if (forAwait)
    parser.report(82);
  if (!isVarDecl) {
    if (destructible & 8 && parser.getToken() !== 1077936155) {
      parser.report(80, "loop");
    }
    init = parseAssignmentExpression(parser, context | 131072, privateScope, 0, 0, tokenStart, init);
  }
  if (parser.getToken() === 18)
    init = parseSequenceExpression(parser, context, privateScope, 0, tokenStart, init);
  consume(parser, context | 32, 1074790417);
  if (parser.getToken() !== 1074790417)
    test = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 1074790417);
  if (parser.getToken() !== 16)
    update = parseExpressions(parser, context, privateScope, 0, 1, parser.tokenStart);
  consume(parser, context | 32, 16);
  const body = parseIterationStatementBody(parser, context, scope, privateScope, labels);
  return parser.finishNode({
    type: "ForStatement",
    init,
    test,
    update,
    body
  }, start);
}
function parseRestrictedIdentifier(parser, context, scope) {
  if (!isValidIdentifier(context, parser.getToken()))
    parser.report(120);
  if ((parser.getToken() & 537079808) === 537079808)
    parser.report(121);
  validateBindingIdentifier(parser, context, 8, parser.getToken(), 0);
  scope?.addBlockName(context, parser.tokenValue, 8, parser.tokenStart, parser.currentLocation);
  return parseIdentifier(parser, context);
}
function parseImportDeclaration(parser, context, scope) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  let source;
  let sourceParsed = false;
  let phase = null;
  const { tokenStart } = parser;
  let specifiers = [];
  if (parser.getToken() === 134283267) {
    source = parseLiteral(parser, context);
  } else {
    if (parser.getToken() & 143360) {
      const token = parser.getToken();
      const { tokenValue, tokenStart: start2, currentLocation } = parser;
      const isPhaseDefer = parser.features & 2 && (token & -2147483648) === 0 && tokenValue == "defer";
      const isPhaseSource = parser.features & 4 && (token & -2147483648) === 0 && tokenValue == "source";
      if (isPhaseDefer || isPhaseSource) {
        const phaseOrLocal = parseIdentifier(parser, context);
        if (tokenValue === "defer") {
          if (parser.getToken() === 8391476) {
            phase = "defer";
            specifiers = [parseImportNamespaceSpecifier(parser, context, scope)];
          } else if (parser.getToken() === 209011 || parser.getToken() === 18) {
            scope?.addBlockName(context, tokenValue, 8, start2, currentLocation);
            specifiers = [
              parser.finishNode({
                type: "ImportDefaultSpecifier",
                local: phaseOrLocal
              }, tokenStart)
            ];
          } else {
            parser.report(108);
          }
        } else if (parser.getToken() === 209011) {
          const fromToken = parser.getToken();
          const fromStart = parser.tokenStart;
          const fromEnd = parser.currentLocation;
          const fromLocal = parseIdentifier(parser, context);
          if (parser.getToken() === 209011) {
            validateBindingIdentifier(parser, context, 16, fromToken, 0);
            scope?.addBlockName(context, fromLocal.name, 8, fromStart, fromEnd);
            phase = "source";
            specifiers = [
              parser.finishNode({
                type: "ImportDefaultSpecifier",
                local: fromLocal
              }, fromStart)
            ];
          } else {
            scope?.addBlockName(context, tokenValue, 8, start2, currentLocation);
            specifiers = [
              parser.finishNode({
                type: "ImportDefaultSpecifier",
                local: phaseOrLocal
              }, tokenStart)
            ];
            if (parser.getToken() !== 134283267)
              parser.report(105, "Import");
            source = parseLiteral(parser, context);
            sourceParsed = true;
          }
        } else if (parser.getToken() & 143360) {
          phase = "source";
          const localStart = parser.tokenStart;
          const local = parseRestrictedIdentifier(parser, context, scope);
          specifiers = [
            parser.finishNode({
              type: "ImportDefaultSpecifier",
              local
            }, localStart)
          ];
        } else if (parser.getToken() === 18) {
          scope?.addBlockName(context, tokenValue, 8, start2, currentLocation);
          specifiers = [
            parser.finishNode({
              type: "ImportDefaultSpecifier",
              local: phaseOrLocal
            }, tokenStart)
          ];
        } else {
          parser.report(109);
        }
      } else {
        const local = parseRestrictedIdentifier(parser, context, scope);
        specifiers = [
          parser.finishNode({
            type: "ImportDefaultSpecifier",
            local
          }, tokenStart)
        ];
      }
      if (phase === null && !sourceParsed && consumeOpt(parser, context, 18)) {
        switch (parser.getToken()) {
          case 8391476:
            specifiers.push(parseImportNamespaceSpecifier(parser, context, scope));
            break;
          case 2162700:
            parseImportSpecifierOrNamedImports(parser, context, scope, specifiers);
            break;
          default:
            parser.report(107);
        }
      }
    } else {
      switch (parser.getToken()) {
        case 8391476:
          specifiers = [parseImportNamespaceSpecifier(parser, context, scope)];
          break;
        case 2162700:
          parseImportSpecifierOrNamedImports(parser, context, scope, specifiers);
          break;
        case 67174411:
          return parseImportCallDeclaration(parser, context, void 0, start);
        case 67108877:
          return parseImportMetaDeclaration(parser, context, start);
        default:
          parser.report(30, KeywordDescTable[parser.getToken() & 255]);
      }
    }
    if (!sourceParsed)
      source = parseModuleSpecifier(parser, context);
  }
  const attributes = parseImportAttributes(parser, context);
  const node = {
    type: "ImportDeclaration",
    specifiers,
    source,
    attributes,
    ...parser.features & 2 || parser.features & 4 ? { phase } : null
  };
  matchOrInsertSemicolon(parser, context | 32);
  return parser.finishNode(node, start);
}
function parseImportNamespaceSpecifier(parser, context, scope) {
  const { tokenStart } = parser;
  nextToken(parser, context);
  consume(parser, context, 77932);
  if ((parser.getToken() & 134217728) === 134217728) {
    throw new ParseError(tokenStart, parser.currentLocation, 30, KeywordDescTable[parser.getToken() & 255]);
  }
  return parser.finishNode({
    type: "ImportNamespaceSpecifier",
    local: parseRestrictedIdentifier(parser, context, scope)
  }, tokenStart);
}
function parseModuleSpecifier(parser, context) {
  consume(parser, context, 209011);
  if (parser.getToken() !== 134283267)
    parser.report(105, "Import");
  return parseLiteral(parser, context);
}
function parseImportSpecifierOrNamedImports(parser, context, scope, specifiers) {
  nextToken(parser, context);
  while (parser.getToken() & 143360 || parser.getToken() === 134283267) {
    let { tokenValue, tokenStart, currentLocation } = parser;
    const start = tokenStart;
    const token = parser.getToken();
    const imported = parseModuleExportName(parser, context);
    let local;
    if (consumeOpt(parser, context, 77932)) {
      if ((parser.getToken() & 134217728) === 134217728 || parser.getToken() === 18) {
        parser.report(106);
      } else {
        validateBindingIdentifier(parser, context, 16, parser.getToken(), 0);
      }
      tokenValue = parser.tokenValue;
      tokenStart = parser.tokenStart;
      currentLocation = parser.currentLocation;
      local = parseIdentifier(parser, context);
    } else if (imported.type === "Identifier") {
      validateBindingIdentifier(parser, context, 16, token, 0);
      local = parser.cloneIdentifier(imported);
    } else {
      parser.report(25, KeywordDescTable[77932 & 255]);
    }
    scope?.addBlockName(context, tokenValue, 8, tokenStart, currentLocation);
    specifiers.push(parser.finishNode({
      type: "ImportSpecifier",
      local,
      imported
    }, start));
    if (parser.getToken() !== 1074790415)
      consume(parser, context, 18);
  }
  consume(parser, context, 1074790415);
  return specifiers;
}
function parseImportMetaDeclaration(parser, context, start) {
  let expr = parseImportMetaExpression(parser, context, parser.finishNode({
    type: "Identifier",
    name: "import"
  }, start), start);
  expr = parseMemberOrUpdateExpression(parser, context, void 0, expr, 0, 0, start);
  expr = parseAssignmentExpression(parser, context, void 0, 0, 0, start, expr);
  if (parser.getToken() === 18) {
    expr = parseSequenceExpression(parser, context, void 0, 0, start, expr);
  }
  return parseExpressionStatement(parser, context, expr, start);
}
function parseImportCallDeclaration(parser, context, privateScope, start) {
  let expr = parseImportExpression(parser, context, privateScope, 0, start);
  parser.assignable = 2;
  expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 0, start);
  expr = parseAssignmentExpression(parser, context, privateScope, 0, 0, start, expr);
  if (parser.getToken() === 18) {
    expr = parseSequenceExpression(parser, context, privateScope, 0, start, expr);
  }
  return parseExpressionStatement(parser, context, expr, start);
}
function parseExportDeclaration(parser, context, scope) {
  const start = parser.leadingDecorators.decorators.length ? parser.leadingDecorators.start : parser.tokenStart;
  nextToken(parser, context | 32);
  const isDefaultExport = consumeOpt(parser, context | 32, 20561);
  if (parser.leadingDecorators.decorators.length && parser.getToken() !== 86094) {
    parser.report(172);
  }
  const specifiers = [];
  let declaration = null;
  let source = null;
  let attributes = [];
  if (isDefaultExport) {
    switch (parser.getToken()) {
      case 86104: {
        declaration = parseFunctionDeclaration(parser, context, scope, void 0, 1, 1, 0, parser.tokenStart, 4);
        break;
      }
      case 133:
        if (!(parser.features & 1)) {
          parser.report(30, "@");
        }
      case 86094:
        declaration = parseClassDeclaration(parser, context, scope, void 0, 1);
        break;
      case 209005: {
        const { tokenStart } = parser;
        declaration = parseIdentifier(parser, context);
        const { flags } = parser;
        if ((flags & 1) === 0 && parser.getToken() === 86104) {
          declaration = parseFunctionDeclaration(parser, context, scope, void 0, 1, 1, 1, tokenStart, 4);
          break;
        }
        if (parser.getToken() === 10) {
          declaration = parseArrowFromIdentifier(parser, context & -9, void 0, "async", declaration, 0, 1, 0, tokenStart);
        } else if ((flags & 1) === 0 && parser.getToken() === 67174411) {
          declaration = parseAsyncArrowOrCallExpression(parser, context, void 0, declaration, 1, 1, flags, tokenStart);
          declaration = parseMemberOrUpdateExpression(parser, context, void 0, declaration, 0, 0, tokenStart);
          declaration = parseAssignmentExpression(parser, context, void 0, 0, 0, tokenStart, declaration);
        } else if ((flags & 1) === 0 && parser.getToken() & 143360) {
          if (scope)
            scope = createArrowHeadParsingScope(parser, context, parser.tokenValue, parser.tokenStart, parser.currentLocation);
          declaration = parseIdentifier(parser, context);
          declaration = parseArrowFunctionExpression(parser, context, scope, void 0, [declaration], 1, tokenStart);
        } else {
          declaration = parseMemberOrUpdateExpression(parser, context, void 0, declaration, 0, 0, tokenStart);
          declaration = parseAssignmentExpression(parser, context, void 0, 0, 0, tokenStart, declaration);
        }
        matchOrInsertSemicolon(parser, context | 32);
        break;
      }
      default:
        declaration = parseExpression(parser, context, void 0, 1, 0, parser.tokenStart);
        matchOrInsertSemicolon(parser, context | 32);
    }
    if (scope)
      parser.declareUnboundVariable("default");
    return parser.finishNode({
      type: "ExportDefaultDeclaration",
      declaration
    }, start);
  }
  switch (parser.getToken()) {
    case 8391476: {
      nextToken(parser, context);
      let exported = null;
      const isNamedDeclaration = consumeOpt(parser, context, 77932);
      if (isNamedDeclaration) {
        if (scope)
          parser.declareUnboundVariable(parser.tokenValue);
        exported = parseModuleExportName(parser, context);
      }
      consume(parser, context, 209011);
      if (parser.getToken() !== 134283267)
        parser.report(105, "Export");
      source = parseLiteral(parser, context);
      const attributes2 = parseImportAttributes(parser, context);
      const node2 = {
        type: "ExportAllDeclaration",
        source,
        exported,
        attributes: attributes2
      };
      matchOrInsertSemicolon(parser, context | 32);
      return parser.finishNode(node2, start);
    }
    case 2162700: {
      nextToken(parser, context);
      const tmpExportedNames = [];
      const tmpExportedBindings = [];
      let hasLiteralLocal = 0;
      while (parser.getToken() & 143360 || parser.getToken() === 134283267) {
        const { tokenStart, tokenValue } = parser;
        const local = parseModuleExportName(parser, context);
        if (local.type === "Literal") {
          hasLiteralLocal = 1;
        }
        let exported;
        if (parser.getToken() === 77932) {
          nextToken(parser, context);
          if ((parser.getToken() & 143360) === 0 && parser.getToken() !== 134283267) {
            parser.report(106);
          }
          if (scope) {
            tmpExportedNames.push(parser.tokenValue);
            tmpExportedBindings.push(tokenValue);
          }
          exported = parseModuleExportName(parser, context);
        } else {
          if (scope) {
            tmpExportedNames.push(parser.tokenValue);
            tmpExportedBindings.push(parser.tokenValue);
          }
          exported = local.type === "Literal" ? parser.cloneStringLiteral(local) : parser.cloneIdentifier(local);
        }
        specifiers.push(parser.finishNode({
          type: "ExportSpecifier",
          local,
          exported
        }, tokenStart));
        if (parser.getToken() !== 1074790415)
          consume(parser, context, 18);
      }
      consume(parser, context, 1074790415);
      if (consumeOpt(parser, context, 209011)) {
        if (parser.getToken() !== 134283267)
          parser.report(105, "Export");
        source = parseLiteral(parser, context);
        attributes = parseImportAttributes(parser, context);
        if (scope) {
          tmpExportedNames.forEach((n) => parser.declareUnboundVariable(n));
        }
      } else {
        if (hasLiteralLocal) {
          parser.report(174);
        }
        if (scope) {
          tmpExportedNames.forEach((n) => parser.declareUnboundVariable(n));
          tmpExportedBindings.forEach((b) => parser.addBindingToExports(b));
        }
      }
      matchOrInsertSemicolon(parser, context | 32);
      break;
    }
    case 133:
      if (!(parser.features & 1)) {
        parser.report(30, "@");
      }
    case 86094:
      declaration = parseClassDeclaration(parser, context, scope, void 0, 2);
      break;
    case 86104:
      declaration = parseFunctionDeclaration(parser, context, scope, void 0, 1, 2, 0, parser.tokenStart, 4);
      break;
    case 241737:
      declaration = parseLexicalDeclaration(parser, context, scope, void 0, 8, 64);
      break;
    case 86090:
      declaration = parseLexicalDeclaration(parser, context, scope, void 0, 16, 64);
      break;
    case 86088:
      declaration = parseVariableStatement(parser, context, scope, void 0, 64);
      break;
    case 209005: {
      const { tokenStart } = parser;
      nextToken(parser, context);
      if ((parser.flags & 1) === 0 && parser.getToken() === 86104) {
        declaration = parseFunctionDeclaration(parser, context, scope, void 0, 1, 2, 1, tokenStart, 4);
        break;
      }
    }
    default:
      parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
  const node = {
    type: "ExportNamedDeclaration",
    declaration,
    specifiers,
    source,
    attributes
  };
  return parser.finishNode(node, start);
}
function parseExpression(parser, context, privateScope, canAssign, inGroup, start, origin = 0) {
  let expr = parsePrimaryExpression(parser, context, privateScope, 2, 0, canAssign, inGroup, 1, start, origin, context & 131072 ? 0 : 1);
  expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, inGroup, 0, start);
  return parseAssignmentExpression(parser, context, privateScope, inGroup, 0, start, expr);
}
function parseSequenceExpression(parser, context, privateScope, inGroup, start, expr) {
  const expressions = [expr];
  while (consumeOpt(parser, context | 32, 18)) {
    expressions.push(parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart));
  }
  return parser.finishNode({
    type: "SequenceExpression",
    expressions
  }, start);
}
function parseExpressions(parser, context, privateScope, inGroup, canAssign, start) {
  const expr = parseExpression(parser, context, privateScope, canAssign, inGroup, start);
  return parser.getToken() === 18 ? parseSequenceExpression(parser, context, privateScope, inGroup, start, expr) : expr;
}
function parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, start, left) {
  const token = parser.getToken();
  if ((token & 4194304) === 4194304) {
    if (parser.assignable & 2)
      parser.report(26);
    if ((token & 524288) === 524288 && parser.assignable & 4)
      parser.report(26);
    if (!isPattern && token === 1077936155 && left.type === "ArrayExpression" || left.type === "ObjectExpression") {
      reinterpretToPattern(parser, left);
    }
    nextToken(parser, context | 32);
    const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
    parser.assignable = 2;
    return parser.finishNode(isPattern ? {
      type: "AssignmentPattern",
      left,
      right
    } : {
      type: "AssignmentExpression",
      left,
      operator: KeywordDescTable[token & 255],
      right
    }, start);
  }
  if ((token & 8388608) === 8388608) {
    left = parseBinaryExpression(parser, context, privateScope, inGroup, start, 4, token, left);
  }
  if (consumeOpt(parser, context | 32, 22)) {
    left = parseConditionalExpression(parser, context, privateScope, left, start);
  }
  return left;
}
function parseAssignmentExpressionOrPattern(parser, context, privateScope, inGroup, isPattern, start, left) {
  const token = parser.getToken();
  nextToken(parser, context | 32);
  const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
  left = parser.finishNode(isPattern ? {
    type: "AssignmentPattern",
    left,
    right
  } : {
    type: "AssignmentExpression",
    left,
    operator: KeywordDescTable[token & 255],
    right
  }, start);
  parser.assignable = 2;
  return left;
}
function parseConditionalExpression(parser, context, privateScope, test, start) {
  const consequent = parseExpression(parser, (context | 131072) ^ 131072, privateScope, 1, 0, parser.tokenStart);
  consume(parser, context | 32, 21);
  parser.assignable = 1;
  const alternate = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
  parser.assignable = 2;
  return parser.finishNode({
    type: "ConditionalExpression",
    test,
    consequent,
    alternate
  }, start);
}
function parseBinaryExpression(parser, context, privateScope, inGroup, start, minPrecedence, operator, left) {
  if ((parser.flags & 16384) === 16384) {
    parser.flags = (parser.flags | 16384) ^ 16384;
    return left;
  }
  const bit = -((context & 131072) > 0) & 8673330;
  let t;
  let precedence;
  parser.assignable = 2;
  while (parser.getToken() & 8388608) {
    t = parser.getToken();
    precedence = t & 3840;
    if (t & 524288 && operator & 268435456 || operator & 524288 && t & 268435456) {
      parser.report(167);
    }
    if (precedence + ((t === 8391735) << 8) - ((bit === t) << 12) <= minPrecedence)
      break;
    nextToken(parser, context | 32);
    left = parser.finishNode({
      type: t & 524288 || t & 268435456 ? "LogicalExpression" : "BinaryExpression",
      left,
      right: parseBinaryExpression(parser, context, privateScope, inGroup, parser.tokenStart, precedence, t, parseLeftHandSideExpression(parser, context, privateScope, 0, inGroup, 1, (context & 131072) === 0 && (8673330 & 3840) > precedence ? 1 : 0)),
      operator: KeywordDescTable[t & 255]
    }, start);
  }
  if (parser.getToken() === 1077936155)
    parser.report(26);
  return left;
}
function parseUnaryExpression(parser, context, privateScope, isLHS, inGroup) {
  if (!isLHS)
    parser.report(0);
  const { tokenStart } = parser;
  const unaryOperator = parser.getToken();
  nextToken(parser, context | 32);
  const arg = parseLeftHandSideExpression(parser, context, privateScope, 0, inGroup, 1);
  if (parser.getToken() === 8391735)
    parser.report(33);
  if (context & 1 && unaryOperator === 16863276) {
    if (arg.type === "Identifier") {
      parser.report(123);
    } else if (isPropertyWithPrivateFieldKey(arg)) {
      parser.report(129);
    }
  }
  parser.assignable = 2;
  return parser.finishNode({
    type: "UnaryExpression",
    operator: KeywordDescTable[unaryOperator & 255],
    argument: arg,
    prefix: true
  }, tokenStart);
}
function parseAsyncExpression(parser, context, privateScope, inGroup, isLHS, canAssign, inNew, start) {
  const token = parser.getToken();
  const expr = parseIdentifier(parser, context);
  const { flags } = parser;
  if ((flags & 1) === 0) {
    if (parser.getToken() === 86104) {
      return parseFunctionExpression(parser, context, privateScope, 1, inGroup, start);
    }
    if (isValidIdentifier(context, parser.getToken())) {
      if (!isLHS)
        parser.report(0);
      if ((parser.getToken() & 36864) === 36864) {
        parser.flags |= 256;
      }
      return parseAsyncArrowAfterIdent(parser, context, privateScope, canAssign, start);
    }
  }
  if (!inNew && parser.getToken() === 67174411) {
    return parseAsyncArrowOrCallExpression(parser, context, privateScope, expr, canAssign, 1, flags, start);
  }
  if (parser.getToken() === 10) {
    classifyIdentifier(parser, context, token);
    if (inNew)
      parser.report(51);
    if ((token & 36864) === 36864) {
      parser.flags |= 256;
    }
    return parseArrowFromIdentifier(parser, context, privateScope, parser.tokenValue, expr, inNew, canAssign, 0, start);
  }
  parser.assignable = 1;
  return expr;
}
function parseYieldExpressionOrIdentifier(parser, context, privateScope, inGroup, canAssign, start) {
  if (inGroup) {
    if ((parser.destructible & 256) === 0) {
      parser.firstYieldLocation ??= { start, end: parser.currentLocation };
    }
    parser.destructible |= 256;
  }
  if (context & 1024) {
    nextToken(parser, context | 32);
    if (context & 8192)
      throw new ParseError(start, parser.startPosition, 32);
    if (!canAssign)
      parser.report(26);
    if (parser.getToken() === 22)
      parser.report(126);
    let argument = null;
    let delegate = false;
    if ((parser.flags & 1) === 0) {
      delegate = consumeOpt(parser, context | 32, 8391476);
      if (parser.getToken() & (12288 | 65536) || delegate) {
        argument = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
      }
    } else if (parser.getToken() === 8391476) {
      parser.report(30, KeywordDescTable[parser.getToken() & 255]);
    }
    if (parser.getToken() & (67108864 | 8388608)) {
      if (argument === null && (parser.flags & 1) === 0) {
        parser.report(30, KeywordDescTable[parser.getToken() & 255]);
      }
      parser.flags |= 16384;
    }
    parser.assignable = 2;
    return parser.finishNode({
      type: "YieldExpression",
      argument,
      delegate
    }, start);
  }
  if (context & 1)
    parser.report(97, "yield");
  return parseIdentifierOrArrow(parser, context, privateScope, 0, canAssign);
}
function parseAwaitExpressionOrIdentifier(parser, context, privateScope, inNew, inGroup, canAssign, start) {
  if (inGroup) {
    if ((parser.destructible & 128) === 0) {
      parser.firstAwaitLocation ??= { start, end: parser.currentLocation };
    }
    parser.destructible |= 128;
  }
  if (context & 524288)
    parser.report(179);
  const isEscaped = (parser.getToken() & -2147483648) !== 0;
  const allowRegExp = !isEscaped && context & (2048 | 2) ? 1 : 0;
  const possibleIdentifierOrArrowFunc = parseIdentifierOrArrow(parser, context, privateScope, allowRegExp, canAssign);
  const isIdentifier = isEscaped || possibleIdentifierOrArrowFunc.type === "ArrowFunctionExpression" || (parser.getToken() & 65536) === 0 && (parser.getToken() & 36864) !== 36864;
  if (isIdentifier) {
    if (context & 2048)
      throw new ParseError(start, parser.startPosition, 178);
    if (context & 2)
      throw new ParseError(start, parser.startPosition, 112);
    if (context & 8192 && context & 2048)
      throw new ParseError(start, parser.startPosition, 112);
    return possibleIdentifierOrArrowFunc;
  }
  if (context & 8192 && (context & (2048 | 2) || parser.getToken() & 143360)) {
    throw new ParseError(start, parser.startPosition, 31);
  }
  if (context & 2048 || context & 2 && context & 8) {
    if (inNew)
      throw new ParseError(start, parser.startPosition, 0);
    const argument = parseLeftHandSideExpression(parser, context, privateScope, 0, 0, 1);
    if (parser.getToken() === 8391735)
      parser.report(33);
    parser.assignable = 2;
    return parser.finishNode({
      type: "AwaitExpression",
      argument
    }, start);
  }
  if (context & 2)
    throw new ParseError(start, parser.startPosition, 98);
  return possibleIdentifierOrArrowFunc;
}
function parseFunctionBody(parser, context, scope, privateScope, funcNameToken, functionScope, origin = 0) {
  const { tokenStart } = parser;
  parser.flags &= -4161;
  consume(parser, context | 32, 2162700);
  const body = [];
  if (parser.getToken() !== 1074790415) {
    while (parser.getToken() === 134283267) {
      const { index, tokenStart: tokenStart2, tokenIndex, tokenValue } = parser;
      const token = parser.getToken();
      const expr = parseLiteral(parser, context);
      if (isValidStrictMode(parser, index, tokenIndex, tokenValue)) {
        context |= 1;
        if (parser.flags & 128) {
          throw new ParseError(tokenStart2, parser.currentLocation, 66);
        }
        if (parser.flags & 64) {
          throw new ParseError(tokenStart2, parser.currentLocation, 9);
        }
        if (parser.flags & 4096) {
          throw new ParseError(tokenStart2, parser.currentLocation, 15);
        }
        functionScope?.reportScopeError();
      }
      body.push(parseDirective(parser, context, expr, token, tokenStart2));
    }
    if (context & 1) {
      if (funcNameToken) {
        if ((funcNameToken & 537079808) === 537079808) {
          parser.report(121);
        }
        if ((funcNameToken & 36864) === 36864) {
          parser.report(40);
        }
      }
      if (parser.flags & 512)
        parser.report(121);
      if (parser.flags & 256) {
        if (parser.strictReservedRange) {
          throw new ParseError(parser.strictReservedRange[0], parser.strictReservedRange[1], 120);
        }
        parser.report(120);
      }
    }
  }
  parser.flags = (parser.flags | 512 | 256 | 64 | 4096) ^ (512 | 256 | 64 | 4096);
  parser.destructible = (parser.destructible | 256) ^ 256;
  while (parser.getToken() !== 1074790415) {
    body.push(parseStatementListItem(parser, context, scope, privateScope, {}, 4));
  }
  consume(parser, origin & (16 | 8) ? context | 32 : context, 1074790415);
  parser.flags &= -4289;
  if (parser.getToken() === 1077936155)
    parser.report(26);
  return parser.finishNode({
    type: "BlockStatement",
    body
  }, tokenStart);
}
function parseSuperExpression(parser, context) {
  const { tokenStart } = parser;
  nextToken(parser, context);
  switch (parser.getToken()) {
    case 67108991:
      parser.report(169);
    case 67174411: {
      if ((context & 512) === 0)
        parser.report(28);
      parser.assignable = 2;
      break;
    }
    case 69271571:
    case 67108877: {
      if ((context & 256) === 0)
        parser.report(29);
      parser.assignable = 1;
      break;
    }
    default:
      parser.report(30, "super");
  }
  return parser.finishNode({ type: "Super" }, tokenStart);
}
function parseLeftHandSideExpression(parser, context, privateScope, canAssign, inGroup, isLHS, allowPrivateId = 0) {
  const start = parser.tokenStart;
  const expression = parsePrimaryExpression(parser, context, privateScope, 2, 0, canAssign, inGroup, isLHS, start, 0, allowPrivateId);
  return parseMemberOrUpdateExpression(parser, context, privateScope, expression, inGroup, 0, start);
}
function parseUpdateExpression(parser, context, expr, start) {
  if (parser.assignable & 2 || expr.type === "ArrayExpression" || expr.type === "ObjectExpression") {
    parser.report(55);
  }
  const token = parser.getToken();
  nextToken(parser, context);
  parser.assignable = 2;
  return parser.finishNode({
    type: "UpdateExpression",
    argument: expr,
    operator: KeywordDescTable[token & 255],
    prefix: false
  }, start);
}
function parseMemberOrUpdateExpression(parser, context, privateScope, expr, inGroup, inChain, start) {
  if ((parser.getToken() & 33619968) === 33619968 && (parser.flags & 1) === 0) {
    expr = parseUpdateExpression(parser, context, expr, start);
  } else if ((parser.getToken() & 67108864) === 67108864) {
    if ((parser.flags & 16384) === 16384) {
      parser.flags = (parser.flags | 16384) ^ 16384;
      return expr;
    }
    context = (context | 131072) ^ 131072;
    switch (parser.getToken()) {
      case 67108877: {
        nextToken(parser, (context | 262144 | 8) ^ 8);
        if (context & 16 && parser.getToken() === 131 && parser.tokenValue === "super") {
          parser.report(175);
        }
        parser.assignable = (parser.flags & 2048) === 2048 ? 2 : 1;
        const property = parsePropertyOrPrivatePropertyName(parser, context, privateScope, 1);
        expr = parser.finishNode({
          type: "MemberExpression",
          object: expr,
          computed: false,
          property,
          optional: false
        }, start);
        break;
      }
      case 69271571: {
        if ((parser.flags & 8192) === 8192) {
          parser.flags = (parser.flags | 8192) ^ 8192;
          return expr;
        }
        let restoreHasOptionalChaining = false;
        if ((parser.flags & 2048) === 2048) {
          restoreHasOptionalChaining = true;
          parser.flags = (parser.flags | 2048) ^ 2048;
        }
        nextToken(parser, context | 32);
        const { tokenStart } = parser;
        const property = parseExpressions(parser, context, privateScope, inGroup, 1, tokenStart);
        consume(parser, context, 20);
        parser.assignable = restoreHasOptionalChaining ? 2 : 1;
        expr = parser.finishNode({
          type: "MemberExpression",
          object: expr,
          computed: true,
          property,
          optional: false
        }, start);
        if (restoreHasOptionalChaining) {
          parser.flags |= 2048;
        }
        break;
      }
      case 67174411: {
        if ((parser.flags & 1024) === 1024) {
          parser.flags = (parser.flags | 1024) ^ 1024;
          return expr;
        }
        let restoreHasOptionalChaining = false;
        if ((parser.flags & 2048) === 2048) {
          restoreHasOptionalChaining = true;
          parser.flags = (parser.flags | 2048) ^ 2048;
        }
        const args = parseArguments(parser, context, privateScope, inGroup);
        if (!restoreHasOptionalChaining && !(context & 1) && parser.options.webcompat) {
          parser.assignable = 4;
        } else {
          parser.assignable = 2;
        }
        expr = parser.finishNode({
          type: "CallExpression",
          callee: expr,
          arguments: args,
          optional: false
        }, start);
        if (restoreHasOptionalChaining) {
          parser.flags |= 2048;
        }
        break;
      }
      case 67108991: {
        nextToken(parser, (context | 262144 | 8) ^ 8);
        parser.flags |= 2048;
        parser.assignable = 2;
        expr = parseOptionalChain(parser, context, privateScope, expr, start);
        break;
      }
      default:
        if ((parser.flags & 2048) === 2048) {
          parser.report(168);
        }
        parser.assignable = 2;
        expr = parser.finishNode({
          type: "TaggedTemplateExpression",
          tag: expr,
          quasi: parser.getToken() === 67174408 ? parseTemplate(parser, context | 64, privateScope) : parseTemplateLiteral(parser, context | 64)
        }, start);
    }
    expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 1, start);
  }
  if (inChain === 0 && (parser.flags & 2048) === 2048) {
    parser.flags = (parser.flags | 2048) ^ 2048;
    expr = parser.finishNode({
      type: "ChainExpression",
      expression: expr
    }, start);
  }
  return expr;
}
function parseOptionalChain(parser, context, privateScope, expr, start) {
  let restoreHasOptionalChaining = false;
  let node;
  if (parser.getToken() === 69271571 || parser.getToken() === 67174411) {
    if ((parser.flags & 2048) === 2048) {
      restoreHasOptionalChaining = true;
      parser.flags = (parser.flags | 2048) ^ 2048;
    }
  }
  if (parser.getToken() === 69271571) {
    nextToken(parser, context | 32);
    const { tokenStart } = parser;
    const property = parseExpressions(parser, context, privateScope, 0, 1, tokenStart);
    consume(parser, context, 20);
    parser.assignable = 2;
    node = parser.finishNode({
      type: "MemberExpression",
      object: expr,
      computed: true,
      optional: true,
      property
    }, start);
  } else if (parser.getToken() === 67174411) {
    const args = parseArguments(parser, context, privateScope, 0);
    parser.assignable = 2;
    node = parser.finishNode({
      type: "CallExpression",
      callee: expr,
      arguments: args,
      optional: true
    }, start);
  } else {
    const property = parsePropertyOrPrivatePropertyName(parser, context, privateScope, 1);
    parser.assignable = 2;
    node = parser.finishNode({
      type: "MemberExpression",
      object: expr,
      computed: false,
      optional: true,
      property
    }, start);
  }
  if (restoreHasOptionalChaining) {
    parser.flags |= 2048;
  }
  return node;
}
function parsePropertyOrPrivatePropertyName(parser, context, privateScope, allowPrivateId = 0) {
  if ((parser.getToken() & 143360) === 0 && parser.getToken() !== -2147483527 && parser.getToken() !== -2147483526 && (parser.getToken() !== 131 || !allowPrivateId)) {
    parser.report(162);
  }
  return parser.getToken() === 131 ? parsePrivateIdentifier(parser, context, privateScope, 0) : parseIdentifier(parser, context);
}
function parseUpdateExpressionPrefixed(parser, context, privateScope, inNew, isLHS, start) {
  if (inNew)
    parser.report(56);
  if (!isLHS)
    parser.report(0);
  const token = parser.getToken();
  nextToken(parser, context | 32);
  const arg = parseLeftHandSideExpression(parser, context, privateScope, 0, 0, 1);
  if (parser.assignable & 2) {
    parser.report(55);
  }
  parser.assignable = 2;
  return parser.finishNode({
    type: "UpdateExpression",
    argument: arg,
    operator: KeywordDescTable[token & 255],
    prefix: true
  }, start);
}
function parsePrimaryExpression(parser, context, privateScope, kind, inNew, canAssign, inGroup, isLHS, start, origin = 0, allowPrivateId = 0) {
  if ((parser.getToken() & 143360) === 143360) {
    switch (parser.getToken()) {
      case 209006:
      case 209006 | -2147483648:
        return parseAwaitExpressionOrIdentifier(parser, context, privateScope, inNew, inGroup, canAssign, start);
      case 241771:
        return parseYieldExpressionOrIdentifier(parser, context, privateScope, inGroup, canAssign, start);
      case 209005:
        return parseAsyncExpression(parser, context, privateScope, inGroup, isLHS, canAssign, inNew, start);
    }
    const { tokenValue } = parser;
    const token = parser.getToken();
    const expr = parseIdentifier(parser, context);
    if (parser.getToken() === 10) {
      if (!isLHS)
        parser.report(0);
      classifyIdentifier(parser, context, token);
      if ((token & 36864) === 36864) {
        parser.flags |= 256;
      }
      return parseArrowFromIdentifier(parser, context, privateScope, tokenValue, expr, inNew, canAssign, 0, start, origin);
    }
    if (context & 16 && !(context & 32768) && !(context & 8192) && parser.tokenValue === "arguments" && !(origin & 1 && parser.getToken() === 21))
      throw new ParseError(start, parser.startPosition, 132);
    if ((token & 255) === (241737 & 255)) {
      if (context & 1)
        parser.report(115);
      if (kind & (8 | 16))
        parser.report(100);
    }
    parser.assignable = context & 1 && (token & 537079808) === 537079808 ? 2 : 1;
    return expr;
  }
  if ((parser.getToken() & 134217728) === 134217728) {
    return parseLiteral(parser, context);
  }
  switch (parser.getToken()) {
    case 33619993:
    case 33619994:
      return parseUpdateExpressionPrefixed(parser, context, privateScope, inNew, isLHS, start);
    case 16863276:
    case 16842798:
    case 16842799:
    case 25233968:
    case 25233969:
    case 16863275:
    case 16863277:
      return parseUnaryExpression(parser, context, privateScope, isLHS, inGroup);
    case 86104:
      return parseFunctionExpression(parser, context, privateScope, 0, inGroup, start);
    case 2162700:
      return parseObjectLiteral(parser, context, privateScope, canAssign ? 0 : 1, inGroup);
    case 69271571:
      return parseArrayLiteral(parser, context, privateScope, canAssign ? 0 : 1, inGroup);
    case 67174411:
      return parseParenthesizedExpression(parser, context, privateScope, canAssign, 1, start, origin);
    case 86021:
    case 86022:
    case 86023:
      return parseNullOrTrueOrFalseLiteral(parser, context);
    case 86111:
      return parseThisExpression(parser, context);
    case 65540:
      return parseRegExpLiteral(parser, context);
    case 133:
      if (!(parser.features & 1)) {
        parser.report(30, "@");
      }
    case 86094:
      return parseClassExpression(parser, context, privateScope, inGroup, start);
    case 86109:
      return parseSuperExpression(parser, context);
    case 67174409:
      return parseTemplateLiteral(parser, context);
    case 67174408:
      return parseTemplate(parser, context, privateScope);
    case 86107:
      return parseNewExpression(parser, context, privateScope, inGroup);
    case 134283389:
      return parseBigIntLiteral(parser, context);
    case 131: {
      if (!allowPrivateId)
        parser.report(30, "PrivateField");
      const { tokenStart } = parser;
      const expression = parsePrivateIdentifier(parser, context, privateScope, 0);
      if (parser.getToken() !== 8673330) {
        throw new ParseError(tokenStart, parser.startPosition, 151);
      }
      return expression;
    }
    case 86106:
      return parseImportCallOrMetaExpression(parser, context, privateScope, inNew, inGroup, start);
    case 8456256:
      if (parser.options.jsx) {
        const element = parseJSXRootElementOrFragment(parser, context, privateScope, 0, parser.tokenStart);
        parser.assignable = 2;
        return element;
      }
    default:
      if (isValidIdentifier(context, parser.getToken())) {
        return parseIdentifierOrArrow(parser, context, privateScope, 0, canAssign);
      }
      parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
}
function parseImportCallOrMetaExpression(parser, context, privateScope, inNew, inGroup, start) {
  let expr = parseIdentifier(parser, context);
  if (parser.getToken() === 67108877) {
    return parseImportMetaExpression(parser, context, expr, start, privateScope, inGroup, inNew);
  }
  if (inNew)
    parser.report(144);
  expr = parseImportExpression(parser, context, privateScope, inGroup, start);
  parser.assignable = 2;
  return parseMemberOrUpdateExpression(parser, context, privateScope, expr, inGroup, 0, start);
}
function parseImportMetaExpression(parser, context, meta, start, privateScope, inGroup = 0, inNew = 0) {
  const propertyStart = parser.tokenStart;
  const propertyEnd = parser.currentLocation;
  nextToken(parser, context);
  const token = parser.getToken();
  const isPhaseDefer = parser.features & 2 && (token & -2147483648) === 0 && parser.tokenValue === "defer";
  const isPhaseSource = parser.features & 4 && (token & -2147483648) === 0 && parser.tokenValue === "source";
  if (isPhaseDefer || isPhaseSource) {
    if (inNew)
      parser.report(144);
    nextToken(parser, context);
    const expression = parseImportExpression(parser, context, privateScope, inGroup, start, parser.tokenValue);
    parser.assignable = 2;
    return expression;
  }
  if ((context & 2) === 0) {
    throw new ParseError(propertyStart, propertyEnd, 171);
  }
  if (token !== 209031 && parser.tokenValue !== "meta") {
    parser.report(176);
  } else if (token & -2147483648) {
    parser.report(177);
  }
  parser.assignable = 2;
  return parser.finishNode({
    type: "MetaProperty",
    meta,
    property: parseIdentifier(parser, context)
  }, start);
}
function parseImportExpression(parser, context, privateScope, inGroup, start, phase = null) {
  consume(parser, context | 32, 67174411);
  if (parser.getToken() === 14)
    parser.report(145);
  const source = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
  let options = null;
  if (parser.getToken() === 18) {
    consume(parser, context, 18);
    if (parser.getToken() !== 16) {
      const expContext = (context | 131072) ^ 131072;
      options = parseExpression(parser, expContext, privateScope, 1, inGroup, parser.tokenStart);
    }
    consumeOpt(parser, context, 18);
  }
  const node = {
    type: "ImportExpression",
    source,
    options,
    ...parser.features & 2 || parser.features & 4 ? { phase } : null
  };
  consume(parser, context, 16);
  return parser.finishNode(node, start);
}
function parseImportAttributes(parser, context) {
  if (!consumeOpt(parser, context, 20579))
    return [];
  consume(parser, context, 2162700);
  const attributes = [];
  const keysContent = /* @__PURE__ */ new Set();
  while (parser.getToken() !== 1074790415) {
    const start = parser.tokenStart;
    const key = parseIdentifierOrStringLiteral(parser, context);
    consume(parser, context, 21);
    const value = parseStringLiteral(parser, context);
    const keyContent = key.type === "Literal" ? key.value : key.name;
    if (keysContent.has(keyContent)) {
      parser.report(147, keyContent);
    }
    keysContent.add(keyContent);
    attributes.push(parser.finishNode({
      type: "ImportAttribute",
      key,
      value
    }, start));
    if (parser.getToken() !== 1074790415) {
      consume(parser, context, 18);
    }
  }
  consume(parser, context, 1074790415);
  return attributes;
}
function parseStringLiteral(parser, context) {
  if (parser.getToken() === 134283267) {
    return parseLiteral(parser, context);
  } else {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
}
function parseIdentifierOrStringLiteral(parser, context) {
  if (parser.getToken() === 134283267) {
    return parseLiteral(parser, context);
  } else if (parser.getToken() & 143360) {
    return parseIdentifier(parser, context);
  } else {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
}
function parseModuleExportName(parser, context) {
  if (parser.getToken() === 134283267) {
    const value = parser.tokenValue;
    if (!value.isWellFormed()) {
      parser.report(173);
    }
    return parseLiteral(parser, context);
  } else if (parser.getToken() & 143360) {
    return parseIdentifier(parser, context);
  } else {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
}
function parseBigIntLiteral(parser, context) {
  const { tokenRaw, tokenValue, tokenStart } = parser;
  nextToken(parser, context);
  parser.assignable = 2;
  const node = {
    type: "Literal",
    value: tokenValue,
    bigint: String(tokenValue)
  };
  if (parser.options.raw) {
    node.raw = tokenRaw;
  }
  return parser.finishNode(node, tokenStart);
}
function parseTemplateLiteral(parser, context) {
  parser.assignable = 2;
  reportTemplateEscapeError(parser, context);
  const { tokenValue, tokenRaw, tokenStart } = parser;
  consume(parser, context, 67174409);
  const quasis = [parseTemplateElement(parser, tokenValue, tokenRaw, tokenStart, true)];
  return parser.finishNode({
    type: "TemplateLiteral",
    expressions: [],
    quasis
  }, tokenStart);
}
function parseTemplate(parser, context, privateScope) {
  context = (context | 131072) ^ 131072;
  const substitutionContext = context & -65;
  reportTemplateEscapeError(parser, context);
  const { tokenValue, tokenRaw, tokenStart } = parser;
  consume(parser, substitutionContext | 32, 67174408);
  const quasis = [parseTemplateElement(parser, tokenValue, tokenRaw, tokenStart, false)];
  const expressions = [parseExpressions(parser, substitutionContext, privateScope, 0, 1, parser.tokenStart)];
  if (parser.getToken() !== 1074790415)
    parser.report(83);
  while (parser.setToken(scanTemplateTail(parser, context), true) !== 67174409) {
    reportTemplateEscapeError(parser, context);
    const { tokenValue: tokenValue2, tokenRaw: tokenRaw2, tokenStart: tokenStart2 } = parser;
    consume(parser, substitutionContext | 32, 67174408);
    quasis.push(parseTemplateElement(parser, tokenValue2, tokenRaw2, tokenStart2, false));
    expressions.push(parseExpressions(parser, substitutionContext, privateScope, 0, 1, parser.tokenStart));
    if (parser.getToken() !== 1074790415)
      parser.report(83);
  }
  {
    reportTemplateEscapeError(parser, context);
    const { tokenValue: tokenValue2, tokenRaw: tokenRaw2, tokenStart: tokenStart2 } = parser;
    consume(parser, context, 67174409);
    quasis.push(parseTemplateElement(parser, tokenValue2, tokenRaw2, tokenStart2, true));
  }
  parser.assignable = 2;
  return parser.finishNode({
    type: "TemplateLiteral",
    expressions,
    quasis
  }, tokenStart);
}
function reportTemplateEscapeError(parser, context) {
  if ((context & 64) === 0 && parser.templateEscapeError)
    throw parser.templateEscapeError;
}
function parseTemplateElement(parser, cooked, raw, start, tail) {
  const node = parser.finishNode({
    type: "TemplateElement",
    value: {
      cooked,
      raw
    },
    tail
  }, start);
  const tailSize = tail ? 1 : 2;
  const { ranges } = parser.options;
  if (ranges) {
    if (ranges.start)
      node.start += 1;
    if (ranges.end)
      node.end -= tailSize;
    if (ranges.range) {
      node.range[0] += 1;
      node.range[1] -= tailSize;
    }
  }
  if (parser.options.loc) {
    node.loc.start.column += 1;
    node.loc.end.column -= tailSize;
  }
  return node;
}
function parseSpreadElement(parser, context, privateScope) {
  const start = parser.tokenStart;
  context = (context | 131072) ^ 131072;
  consume(parser, context | 32, 14);
  const argument = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
  parser.assignable = 1;
  return parser.finishNode({
    type: "SpreadElement",
    argument
  }, start);
}
function parseArguments(parser, context, privateScope, inGroup) {
  nextToken(parser, context | 32);
  const args = [];
  if (parser.getToken() === 16) {
    nextToken(parser, context);
    return args;
  }
  while (parser.getToken() !== 16) {
    if (parser.getToken() === 14) {
      args.push(parseSpreadElement(parser, context, privateScope));
    } else {
      args.push(parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart));
    }
    if (parser.getToken() !== 18)
      break;
    nextToken(parser, context | 32);
    if (parser.getToken() === 16)
      break;
  }
  consume(parser, context, 16);
  return args;
}
function parseIdentifier(parser, context, allowRegExp = 0) {
  const { tokenValue, tokenStart } = parser;
  nextToken(parser, context | (allowRegExp ? 32 : 0));
  return parser.finishNode({
    type: "Identifier",
    name: tokenValue
  }, tokenStart);
}
function parseLiteral(parser, context) {
  const { tokenValue, tokenRaw, tokenStart } = parser;
  if (parser.getToken() === 134283389) {
    return parseBigIntLiteral(parser, context);
  }
  const node = {
    type: "Literal",
    value: tokenValue
  };
  if (parser.options.raw) {
    node.raw = tokenRaw;
  }
  nextToken(parser, context);
  parser.assignable = 2;
  return parser.finishNode(node, tokenStart);
}
function parseNullOrTrueOrFalseLiteral(parser, context) {
  const start = parser.tokenStart;
  const raw = KeywordDescTable[parser.getToken() & 255];
  const value = parser.getToken() === 86023 ? null : raw === "true";
  const node = {
    type: "Literal",
    value
  };
  if (parser.options.raw) {
    node.raw = raw;
  }
  nextToken(parser, context);
  parser.assignable = 2;
  return parser.finishNode(node, start);
}
function parseThisExpression(parser, context) {
  const { tokenStart } = parser;
  nextToken(parser, context);
  parser.assignable = 2;
  return parser.finishNode({
    type: "ThisExpression"
  }, tokenStart);
}
function parseFunctionDeclaration(parser, context, scope, privateScope, allowGen, flags, isAsync, start, origin = 0) {
  nextToken(parser, context | 32);
  const isGenerator = allowGen ? optionalBit(parser, context, 8391476) : 0;
  let id = null;
  let funcNameToken;
  let functionScope = scope ? parser.createScope() : void 0;
  if (parser.getToken() === 67174411) {
    if ((flags & 1) === 0)
      parser.report(39, "Function");
  } else {
    const kind = origin & 4 && ((context & 8) === 0 || (context & 2) === 0) ? 4 : 64 | (isAsync ? 1024 : 0) | (isGenerator ? 1024 : 0);
    validateFunctionName(parser, context, parser.getToken());
    if (scope) {
      scope.addVarOrBlock(context, parser.tokenValue, kind, parser.tokenStart, parser.currentLocation, origin);
      functionScope = functionScope?.createChildScope(128);
      if (flags) {
        if (flags & 2) {
          parser.declareUnboundVariable(parser.tokenValue);
        }
      }
    }
    funcNameToken = parser.getToken();
    if (parser.getToken() & 143360) {
      id = parseIdentifier(parser, context);
    } else {
      parser.report(30, KeywordDescTable[parser.getToken() & 255]);
    }
  }
  {
    const modifierFlags2 = 256 | 512 | 1024 | 2048 | 8192 | 16384;
    context = (context | modifierFlags2) ^ modifierFlags2 | 65536 | (isAsync ? 2048 : 0) | (isGenerator ? 1024 : 0) | (isGenerator ? 0 : 262144);
  }
  functionScope = functionScope?.createChildScope(256);
  const params = parseFormalParametersOrFormalList(parser, (context | 8192) & -524289, functionScope, privateScope, 0, 1);
  const modifierFlags = 8 | 4 | 128 | 524288;
  const body = parseFunctionBody(parser, (context | modifierFlags) ^ modifierFlags | 32768 | 4096, functionScope?.createChildScope(64), privateScope, funcNameToken, functionScope, 8);
  return parser.finishNode({
    type: "FunctionDeclaration",
    id,
    params,
    body,
    async: isAsync === 1,
    generator: isGenerator === 1
  }, start);
}
function parseFunctionExpression(parser, context, privateScope, isAsync, inGroup, start) {
  nextToken(parser, context | 32);
  const isGenerator = optionalBit(parser, context, 8391476);
  const generatorAndAsyncFlags = (isAsync ? 2048 : 0) | (isGenerator ? 1024 : 0);
  let id = null;
  let funcNameToken;
  let scope = parser.createScopeIfLexical();
  const modifierFlags = 256 | 512 | 1024 | 2048 | 8192 | 16384 | 524288;
  if (parser.getToken() & 143360) {
    validateFunctionName(parser, (context | modifierFlags) ^ modifierFlags | generatorAndAsyncFlags, parser.getToken());
    scope = scope?.createChildScope(128);
    funcNameToken = parser.getToken();
    id = parseIdentifier(parser, context);
  }
  context = (context | modifierFlags) ^ modifierFlags | 65536 | generatorAndAsyncFlags | (isGenerator ? 0 : 262144);
  scope = scope?.createChildScope(256);
  const params = parseFormalParametersOrFormalList(parser, (context | 8192) & -524289, scope, privateScope, inGroup, 1);
  const body = parseFunctionBody(parser, context & -131229 | 32768 | 4096, scope?.createChildScope(64), privateScope, funcNameToken, scope);
  parser.assignable = 2;
  return parser.finishNode({
    type: "FunctionExpression",
    id,
    params,
    body,
    async: isAsync === 1,
    generator: isGenerator === 1
  }, start);
}
function parseArrayLiteral(parser, context, privateScope, skipInitializer, inGroup) {
  const expr = parseArrayExpressionOrPattern(parser, context, void 0, privateScope, skipInitializer, inGroup, 0, 2);
  if (parser.destructible & 64) {
    parser.report(63);
  }
  if (parser.destructible & 8) {
    parser.report(62);
  }
  if (expr.type === "ArrayExpression")
    parser.assignable = 2;
  return expr;
}
function parseArrayExpressionOrPattern(parser, context, scope, privateScope, skipInitializer, inGroup, isPattern, kind, origin = 0) {
  const { tokenStart: start } = parser;
  nextToken(parser, context | 32);
  const elements = [];
  let destructible = 0;
  context = (context | 131072) ^ 131072;
  while (parser.getToken() !== 20) {
    if (consumeOpt(parser, context | 32, 18)) {
      elements.push(null);
    } else {
      let left;
      const { tokenStart, tokenValue, currentLocation } = parser;
      const token = parser.getToken();
      if (token & 143360) {
        left = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, inGroup, 1, tokenStart);
        if (parser.getToken() === 1077936155) {
          if (parser.assignable & 2)
            parser.report(26);
          nextToken(parser, context | 32);
          scope?.addVarOrBlock(context, tokenValue, kind, tokenStart, currentLocation, origin);
          const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
          left = parser.finishNode(isPattern ? {
            type: "AssignmentPattern",
            left,
            right
          } : {
            type: "AssignmentExpression",
            operator: "=",
            left,
            right
          }, tokenStart);
          destructible |= (parser.destructible & 256 ? 256 : 0) | (parser.destructible & 128 ? 128 : 0);
        } else if (parser.getToken() === 18 || parser.getToken() === 20) {
          if (parser.assignable & 2) {
            destructible |= 16;
          } else {
            scope?.addVarOrBlock(context, tokenValue, kind, tokenStart, currentLocation, origin);
          }
          destructible |= (parser.destructible & 256 ? 256 : 0) | (parser.destructible & 128 ? 128 : 0);
        } else {
          destructible |= kind & 1 ? 32 : (kind & 2) === 0 ? 16 : 0;
          left = parseMemberOrUpdateExpression(parser, context, privateScope, left, inGroup, 0, tokenStart);
          if (parser.getToken() !== 18 && parser.getToken() !== 20) {
            if (parser.getToken() !== 1077936155)
              destructible |= 16;
            left = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, left);
          } else if (parser.getToken() !== 1077936155) {
            destructible |= parser.assignable & 1 ? 32 : 16;
          }
        }
      } else if (token & 2097152) {
        left = parser.getToken() === 2162700 ? parseObjectLiteralOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin) : parseArrayExpressionOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin);
        destructible |= parser.destructible;
        parser.assignable = parser.destructible & 16 ? 2 : 1;
        if (parser.getToken() === 18 || parser.getToken() === 20) {
          if (parser.assignable & 2) {
            destructible |= 16;
          }
        } else if (parser.destructible & 8) {
          parser.report(71);
        } else {
          left = parseMemberOrUpdateExpression(parser, context, privateScope, left, inGroup, 0, tokenStart);
          destructible = parser.assignable & 2 ? 16 : 0;
          if (parser.getToken() !== 18 && parser.getToken() !== 20) {
            left = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, left);
          } else if (parser.getToken() !== 1077936155) {
            destructible |= parser.assignable & 1 ? 32 : 16;
          }
        }
      } else if (token === 14) {
        left = parseSpreadOrRestElement(parser, context, scope, privateScope, 20, kind, 0, inGroup, isPattern, origin);
        destructible |= parser.destructible;
        if (parser.getToken() !== 18 && parser.getToken() !== 20)
          parser.report(30, KeywordDescTable[parser.getToken() & 255]);
      } else {
        left = parseLeftHandSideExpression(parser, context, privateScope, 1, 0, 1, context & 131072 ? 0 : 1);
        if (parser.getToken() !== 18 && parser.getToken() !== 20) {
          if (parser.getToken() !== 1077936155)
            destructible |= 16;
          left = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, left);
          if ((kind & (2 | 1)) === 0 && token === 67174411)
            destructible |= 16;
        } else if (parser.assignable & 2) {
          destructible |= 16;
        } else if (token === 67174411) {
          destructible |= parser.assignable & 1 && kind & (2 | 1) ? 32 : 16;
        }
      }
      elements.push(left);
      if (consumeOpt(parser, context | 32, 18)) {
        if (parser.getToken() === 20)
          break;
      } else
        break;
    }
  }
  consume(parser, context, 20);
  const node = parser.finishNode({
    type: isPattern ? "ArrayPattern" : "ArrayExpression",
    elements
  }, start);
  if (!skipInitializer && parser.getToken() & 4194304) {
    return parseArrayOrObjectAssignmentPattern(parser, context, privateScope, destructible, inGroup, isPattern, start, node);
  }
  parser.destructible = destructible;
  return node;
}
function parseArrayOrObjectAssignmentPattern(parser, context, privateScope, destructible, inGroup, isPattern, start, node) {
  if (parser.getToken() !== 1077936155)
    parser.report(26);
  nextToken(parser, context | 32);
  if (destructible & 16)
    parser.report(26);
  if (!isPattern)
    reinterpretToPattern(parser, node);
  const { tokenStart } = parser;
  const right = parseExpression(parser, context, privateScope, 1, inGroup, tokenStart);
  parser.destructible = (destructible | 64 | 8) ^ (8 | 64) | (parser.destructible & 128 ? 128 : 0) | (parser.destructible & 256 ? 256 : 0);
  return parser.finishNode(isPattern ? {
    type: "AssignmentPattern",
    left: node,
    right
  } : {
    type: "AssignmentExpression",
    left: node,
    operator: "=",
    right
  }, start);
}
function parseSpreadOrRestElement(parser, context, scope, privateScope, closingToken, kind, isAsync, inGroup, isPattern, origin = 0) {
  const { tokenStart: start } = parser;
  nextToken(parser, context | 32);
  let argument = null;
  let destructible = 0;
  const { tokenValue, tokenStart, currentLocation } = parser;
  let token = parser.getToken();
  if (token & 143360) {
    parser.assignable = 1;
    argument = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, inGroup, 1, tokenStart);
    token = parser.getToken();
    argument = parseMemberOrUpdateExpression(parser, context, privateScope, argument, inGroup, 0, tokenStart);
    if (parser.getToken() !== 18 && parser.getToken() !== closingToken) {
      if (parser.assignable & 2 && parser.getToken() === 1077936155)
        parser.report(71);
      destructible |= 16;
      argument = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, argument);
    }
    if (parser.assignable & 2) {
      destructible |= 16;
    } else if (token === closingToken || token === 18) {
      scope?.addVarOrBlock(context, tokenValue, kind, tokenStart, currentLocation, origin);
    } else {
      destructible |= 32;
    }
    destructible |= parser.destructible & 128 ? 128 : 0;
  } else if (token === closingToken) {
    parser.report(41);
  } else if (token & 2097152) {
    argument = parser.getToken() === 2162700 ? parseObjectLiteralOrPattern(parser, context, scope, privateScope, 1, inGroup, isPattern, kind, origin) : parseArrayExpressionOrPattern(parser, context, scope, privateScope, 1, inGroup, isPattern, kind, origin);
    token = parser.getToken();
    if (token !== 1077936155 && token !== closingToken && token !== 18) {
      if (parser.destructible & 8)
        parser.report(71);
      argument = parseMemberOrUpdateExpression(parser, context, privateScope, argument, inGroup, 0, tokenStart);
      destructible |= parser.assignable & 1 ? 0 : 16;
      if ((parser.getToken() & 4194304) === 4194304) {
        if (parser.getToken() !== 1077936155)
          destructible |= 16;
        argument = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, argument);
      } else {
        if ((parser.getToken() & 8388608) === 8388608) {
          argument = parseBinaryExpression(parser, context, privateScope, 1, tokenStart, 4, token, argument);
        }
        if (consumeOpt(parser, context | 32, 22)) {
          argument = parseConditionalExpression(parser, context, privateScope, argument, tokenStart);
        }
        destructible |= parser.assignable & 1 ? 32 : 16;
      }
    } else {
      destructible |= closingToken === 1074790415 && token !== 1077936155 ? 16 : parser.destructible;
    }
  } else {
    destructible |= 32;
    argument = parseLeftHandSideExpression(parser, context, privateScope, 1, inGroup, 1, context & 131072 ? 0 : 1);
    const token2 = parser.getToken();
    if (token2 === 1077936155) {
      if (parser.assignable & 2)
        parser.report(26);
      argument = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, argument);
      destructible |= 16;
    } else {
      if (token2 === 18) {
        destructible |= 16;
      } else if (token2 !== closingToken) {
        argument = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart, argument);
      }
      destructible |= parser.assignable & 1 ? 32 : 16;
    }
    parser.destructible = destructible;
    if (parser.getToken() !== closingToken && parser.getToken() !== 18)
      parser.report(163);
    return parser.finishNode({
      type: isPattern ? "RestElement" : "SpreadElement",
      argument
    }, start);
  }
  if (parser.getToken() !== closingToken) {
    if (kind & 1)
      destructible |= isAsync ? 16 : 32;
    if (consumeOpt(parser, context | 32, 1077936155)) {
      if (destructible & 16)
        parser.report(26);
      reinterpretToPattern(parser, argument);
      const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
      argument = parser.finishNode(isPattern ? {
        type: "AssignmentPattern",
        left: argument,
        right
      } : {
        type: "AssignmentExpression",
        left: argument,
        operator: "=",
        right
      }, tokenStart);
      destructible = 16;
    } else {
      destructible |= 16;
    }
  }
  parser.destructible = destructible;
  return parser.finishNode({
    type: isPattern ? "RestElement" : "SpreadElement",
    argument
  }, start);
}
function parseMethodDefinition(parser, context, privateScope, kind, inGroup, start) {
  const modifierFlags = 1024 | 2048 | 8192 | ((kind & 64) === 0 ? 512 | 16384 : 0);
  context = (context | modifierFlags) ^ modifierFlags | (kind & 8 ? 1024 : 0) | (kind & 16 ? 2048 : 0) | (kind & 64 ? 16384 : 0) | 256 | 32768 | 65536;
  let scope = parser.createScopeIfLexical(256);
  const params = parseMethodFormals(parser, (context | 8192) & -524289, scope, privateScope, kind, 1, inGroup);
  scope = scope?.createChildScope(64);
  const body = parseFunctionBody(parser, context & -655501 | 32768 | 4096, scope, privateScope, void 0, scope?.parent);
  return parser.finishNode({
    type: "FunctionExpression",
    params,
    body,
    async: (kind & 16) > 0,
    generator: (kind & 8) > 0,
    id: null
  }, start);
}
function parseObjectLiteral(parser, context, privateScope, skipInitializer, inGroup) {
  const expr = parseObjectLiteralOrPattern(parser, context, void 0, privateScope, skipInitializer, inGroup, 0, 2);
  if (parser.destructible & 64) {
    parser.report(63);
  }
  if (parser.destructible & 8) {
    parser.report(62);
  }
  if (expr.type === "ObjectExpression")
    parser.assignable = 2;
  return expr;
}
function parseObjectLiteralOrPattern(parser, context, scope, privateScope, skipInitializer, inGroup, isPattern, kind, origin = 0) {
  const { tokenStart: start } = parser;
  nextToken(parser, context);
  const properties = [];
  let destructible = 0;
  let prototypeCount = 0;
  context = (context | 131072) ^ 131072;
  while (parser.getToken() !== 1074790415) {
    const { tokenValue, tokenStart, currentLocation } = parser;
    const token = parser.getToken();
    if (token === 14) {
      properties.push(parseSpreadOrRestElement(parser, context, scope, privateScope, 1074790415, kind, 0, inGroup, isPattern, origin));
    } else {
      let state = 0;
      let key = null;
      let value;
      if (parser.getToken() & 143360 || parser.getToken() === -2147483527 || parser.getToken() === -2147483526) {
        if (parser.getToken() === -2147483526)
          destructible |= 16;
        key = parseIdentifier(parser, context);
        if (parser.getToken() === 18 || parser.getToken() === 1074790415 || parser.getToken() === 1077936155) {
          state |= 4;
          if (token === -2147483526 || token & -2147483648 && context & 1024 && tokenValue === "yield") {
            parser.report(95);
          }
          if (context & 16 && !(context & 32768) && !(context & 8192) && tokenValue === "arguments")
            throw new ParseError(tokenStart, currentLocation, 132);
          if (context & 1 && (token & 537079808) === 537079808) {
            destructible |= 16;
          } else {
            validateBindingIdentifier(parser, context, kind, token, 0);
          }
          scope?.addVarOrBlock(context, tokenValue, kind, tokenStart, currentLocation, origin);
          if (consumeOpt(parser, context | 32, 1077936155)) {
            destructible |= 8;
            const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
            destructible |= (parser.destructible & 256 ? 256 : 0) | (parser.destructible & 128 ? 128 : 0);
            value = parser.finishNode({
              type: "AssignmentPattern",
              left: parser.cloneIdentifier(key),
              right
            }, tokenStart);
          } else {
            destructible |= ((token & 255) === (209006 & 255) ? 128 : 0) | (token === -2147483527 ? 16 : 0);
            value = parser.cloneIdentifier(key);
          }
        } else if (consumeOpt(parser, context | 32, 21)) {
          const { tokenStart: tokenStart2, currentLocation: currentLocation2 } = parser;
          if (tokenValue === "__proto__")
            prototypeCount++;
          if (parser.getToken() & 143360) {
            const tokenAfterColon = parser.getToken();
            const valueAfterColon = parser.tokenValue;
            value = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, inGroup, 1, tokenStart2);
            const token2 = parser.getToken();
            value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (token2 === 1077936155 || token2 === 1074790415 || token2 === 18) {
                destructible |= parser.destructible & 128 ? 128 : 0;
                if (parser.assignable & 2) {
                  destructible |= 16;
                } else if ((tokenAfterColon & 143360) === 143360) {
                  scope?.addVarOrBlock(context, valueAfterColon, kind, tokenStart2, currentLocation2, origin);
                }
              } else {
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            } else if ((parser.getToken() & 4194304) === 4194304) {
              if (parser.assignable & 2) {
                destructible |= 16;
              } else if (token2 !== 1077936155) {
                destructible |= 32;
              } else {
                scope?.addVarOrBlock(context, valueAfterColon, kind, tokenStart2, currentLocation2, origin);
              }
              value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
            } else {
              destructible |= 16;
              if ((parser.getToken() & 8388608) === 8388608) {
                value = parseBinaryExpression(parser, context, privateScope, 1, tokenStart2, 4, token2, value);
              }
              if (consumeOpt(parser, context | 32, 22)) {
                value = parseConditionalExpression(parser, context, privateScope, value, tokenStart2);
              }
            }
          } else if ((parser.getToken() & 2097152) === 2097152) {
            value = parser.getToken() === 69271571 ? parseArrayExpressionOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin) : parseObjectLiteralOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin);
            destructible = parser.destructible;
            parser.assignable = destructible & 16 ? 2 : 1;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2)
                destructible |= 16;
            } else if (parser.destructible & 8) {
              parser.report(71);
            } else {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 2 ? 16 : 0;
              if ((parser.getToken() & 4194304) === 4194304) {
                value = parseAssignmentExpressionOrPattern(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              } else {
                if ((parser.getToken() & 8388608) === 8388608) {
                  value = parseBinaryExpression(parser, context, privateScope, 1, tokenStart2, 4, token, value);
                }
                if (consumeOpt(parser, context | 32, 22)) {
                  value = parseConditionalExpression(parser, context, privateScope, value, tokenStart2);
                }
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            }
          } else {
            value = parseLeftHandSideExpression(parser, context, privateScope, 1, inGroup, 1, context & 131072 ? 0 : 1);
            destructible |= parser.assignable & 1 ? 32 : 16;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2)
                destructible |= 16;
            } else {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 2 ? 16 : 0;
              if (parser.getToken() !== 18 && token !== 1074790415) {
                if (parser.getToken() !== 1077936155)
                  destructible |= 16;
                value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              }
            }
          }
        } else if (parser.getToken() === 69271571) {
          destructible |= 16;
          if (token === 209005)
            state |= 16;
          state |= (token === 209008 ? 256 : token === 209009 ? 512 : 1) | 2;
          key = parseComputedPropertyName(parser, context, privateScope, inGroup);
          destructible |= parser.assignable;
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else if (parser.getToken() & 143360) {
          destructible |= 16;
          if (token === -2147483527)
            parser.report(95);
          if (token === 209005) {
            if (parser.flags & 1)
              parser.report(134);
            state |= 16 | 1;
          } else if (token === 209008) {
            state |= 256;
          } else if (token === 209009) {
            state |= 512;
          } else {
            parser.report(0);
          }
          key = parseIdentifier(parser, context);
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else if (parser.getToken() === 67174411) {
          destructible |= 16;
          state |= 1;
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else if (parser.getToken() === 8391476) {
          destructible |= 16;
          if (token === 209008) {
            parser.report(42);
          } else if (token === 209009) {
            parser.report(43);
          } else if (token !== 209005) {
            parser.report(30, KeywordDescTable[8391476 & 255]);
          }
          nextToken(parser, context);
          state |= 8 | 1 | (token === 209005 ? 16 : 0);
          if (parser.getToken() & 143360) {
            key = parseIdentifier(parser, context);
          } else if ((parser.getToken() & 134217728) === 134217728) {
            key = parseLiteral(parser, context);
          } else if (parser.getToken() === 69271571) {
            state |= 2;
            key = parseComputedPropertyName(parser, context, privateScope, inGroup);
            destructible |= parser.assignable;
          } else {
            parser.report(30, KeywordDescTable[parser.getToken() & 255]);
          }
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else if ((parser.getToken() & 134217728) === 134217728) {
          if (token === 209005)
            state |= 16;
          state |= token === 209008 ? 256 : token === 209009 ? 512 : 1;
          destructible |= 16;
          key = parseLiteral(parser, context);
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else {
          parser.report(135);
        }
      } else if ((parser.getToken() & 134217728) === 134217728) {
        key = parseLiteral(parser, context);
        if (parser.getToken() === 21) {
          consume(parser, context | 32, 21);
          const { tokenStart: tokenStart2 } = parser;
          if (tokenValue === "__proto__")
            prototypeCount++;
          if (parser.getToken() & 143360) {
            value = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, inGroup, 1, tokenStart2);
            const { tokenValue: valueAfterColon, tokenStart: start2, currentLocation: currentLocation2 } = parser;
            const token2 = parser.getToken();
            value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (token2 === 1077936155 || token2 === 1074790415 || token2 === 18) {
                if (parser.assignable & 2) {
                  destructible |= 16;
                } else {
                  scope?.addVarOrBlock(context, valueAfterColon, kind, start2, currentLocation2, origin);
                }
              } else {
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            } else if (parser.getToken() === 1077936155) {
              if (parser.assignable & 2)
                destructible |= 16;
              value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
            } else {
              destructible |= 16;
              value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
            }
          } else if ((parser.getToken() & 2097152) === 2097152) {
            value = parser.getToken() === 69271571 ? parseArrayExpressionOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin) : parseObjectLiteralOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin);
            destructible = parser.destructible;
            parser.assignable = destructible & 16 ? 2 : 1;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2) {
                destructible |= 16;
              }
            } else if ((parser.destructible & 8) !== 8) {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 2 ? 16 : 0;
              if ((parser.getToken() & 4194304) === 4194304) {
                value = parseAssignmentExpressionOrPattern(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              } else {
                if ((parser.getToken() & 8388608) === 8388608) {
                  value = parseBinaryExpression(parser, context, privateScope, 1, tokenStart2, 4, token, value);
                }
                if (consumeOpt(parser, context | 32, 22)) {
                  value = parseConditionalExpression(parser, context, privateScope, value, tokenStart2);
                }
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            }
          } else {
            value = parseLeftHandSideExpression(parser, context, privateScope, 1, 0, 1, context & 131072 ? 0 : 1);
            destructible |= parser.assignable & 1 ? 32 : 16;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2) {
                destructible |= 16;
              }
            } else {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 1 ? 0 : 16;
              if (parser.getToken() !== 18 && parser.getToken() !== 1074790415) {
                if (parser.getToken() !== 1077936155)
                  destructible |= 16;
                value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              }
            }
          }
        } else if (parser.getToken() === 67174411) {
          state |= 1;
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
          destructible = 16;
        } else {
          parser.report(136);
        }
      } else if (parser.getToken() === 69271571) {
        key = parseComputedPropertyName(parser, context, privateScope, inGroup);
        destructible |= parser.destructible & 256 ? 256 : 0;
        state |= 2;
        if (parser.getToken() === 21) {
          nextToken(parser, context | 32);
          const { tokenStart: tokenStart2, tokenValue: tokenValue2, currentLocation: currentLocation2 } = parser;
          const tokenAfterColon = parser.getToken();
          if (parser.getToken() & 143360) {
            value = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, inGroup, 1, tokenStart2);
            const token2 = parser.getToken();
            value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
            if ((parser.getToken() & 4194304) === 4194304) {
              destructible |= parser.assignable & 1 ? token2 === 1077936155 ? 0 : 32 : 16;
              value = parseAssignmentExpressionOrPattern(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
            } else if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (token2 === 1077936155 || token2 === 1074790415 || token2 === 18) {
                if (parser.assignable & 2) {
                  destructible |= 16;
                } else if ((tokenAfterColon & 143360) === 143360) {
                  scope?.addVarOrBlock(context, tokenValue2, kind, tokenStart2, currentLocation2, origin);
                }
              } else {
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            } else {
              destructible |= 16;
              value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
            }
          } else if ((parser.getToken() & 2097152) === 2097152) {
            value = parser.getToken() === 69271571 ? parseArrayExpressionOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin) : parseObjectLiteralOrPattern(parser, context, scope, privateScope, 0, inGroup, isPattern, kind, origin);
            destructible = parser.destructible;
            parser.assignable = destructible & 16 ? 2 : 1;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2)
                destructible |= 16;
            } else if (destructible & 8) {
              parser.report(62);
            } else {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 2 ? destructible | 16 : 0;
              if ((parser.getToken() & 4194304) === 4194304) {
                if (parser.getToken() !== 1077936155)
                  destructible |= 16;
                value = parseAssignmentExpressionOrPattern(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              } else {
                if ((parser.getToken() & 8388608) === 8388608) {
                  value = parseBinaryExpression(parser, context, privateScope, 1, tokenStart2, 4, token, value);
                }
                if (consumeOpt(parser, context | 32, 22)) {
                  value = parseConditionalExpression(parser, context, privateScope, value, tokenStart2);
                }
                destructible |= parser.assignable & 1 ? 32 : 16;
              }
            }
          } else {
            value = parseLeftHandSideExpression(parser, context, privateScope, 1, 0, 1, context & 131072 ? 0 : 1);
            destructible |= parser.assignable & 1 ? 32 : 16;
            if (parser.getToken() === 18 || parser.getToken() === 1074790415) {
              if (parser.assignable & 2)
                destructible |= 16;
            } else {
              value = parseMemberOrUpdateExpression(parser, context, privateScope, value, inGroup, 0, tokenStart2);
              destructible = parser.assignable & 1 ? 0 : 16;
              if (parser.getToken() !== 18 && parser.getToken() !== 1074790415) {
                if (parser.getToken() !== 1077936155)
                  destructible |= 16;
                value = parseAssignmentExpression(parser, context, privateScope, inGroup, isPattern, tokenStart2, value);
              }
            }
          }
        } else if (parser.getToken() === 67174411) {
          state |= 1;
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
          destructible = 16;
        } else {
          parser.report(44);
        }
      } else if (token === 8391476) {
        consume(parser, context | 32, 8391476);
        state |= 8;
        if (parser.getToken() & 143360) {
          const token2 = parser.getToken();
          key = parseIdentifier(parser, context);
          state |= 1;
          if (parser.getToken() === 67174411) {
            destructible |= 16;
            value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
          } else {
            throw new ParseError(parser.tokenStart, parser.currentLocation, token2 === 209005 ? 46 : token2 === 209008 || parser.getToken() === 209009 ? 45 : 47, KeywordDescTable[token2 & 255]);
          }
        } else if ((parser.getToken() & 134217728) === 134217728) {
          destructible |= 16;
          key = parseLiteral(parser, context);
          state |= 1;
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else if (parser.getToken() === 69271571) {
          destructible |= 16;
          state |= 2 | 1;
          key = parseComputedPropertyName(parser, context, privateScope, inGroup);
          value = parseMethodDefinition(parser, context, privateScope, state, inGroup, parser.tokenStart);
        } else {
          parser.report(128);
        }
      } else {
        parser.report(30, KeywordDescTable[token & 255]);
      }
      destructible |= parser.destructible & 128 ? 128 : 0;
      parser.destructible = destructible;
      properties.push(parser.finishNode({
        type: "Property",
        key,
        value,
        kind: !(state & 768) ? "init" : state & 512 ? "set" : "get",
        computed: (state & 2) > 0,
        method: (state & 1) > 0,
        shorthand: (state & 4) > 0
      }, tokenStart));
    }
    destructible |= parser.destructible;
    if (parser.getToken() !== 18)
      break;
    nextToken(parser, context);
  }
  consume(parser, context, 1074790415);
  if (prototypeCount > 1)
    destructible |= 64;
  const node = parser.finishNode({
    type: isPattern ? "ObjectPattern" : "ObjectExpression",
    properties
  }, start);
  if (!skipInitializer && parser.getToken() & 4194304) {
    return parseArrayOrObjectAssignmentPattern(parser, context, privateScope, destructible, inGroup, isPattern, start, node);
  }
  parser.destructible = destructible;
  return node;
}
function parseMethodFormals(parser, context, scope, privateScope, kind, type, inGroup) {
  consume(parser, context, 67174411);
  const params = [];
  parser.flags = (parser.flags | 128) ^ 128;
  parser.strictReservedRange = null;
  parser.firstAwaitLocation = null;
  parser.firstYieldLocation = null;
  if (parser.getToken() === 16) {
    if (kind & 512) {
      parser.report(37, "Setter", "one", "");
    }
    nextToken(parser, context);
    return params;
  }
  if (kind & 256) {
    parser.report(37, "Getter", "no", "s");
  }
  if (kind & 512 && parser.getToken() === 14) {
    parser.report(38);
  }
  context = (context | 131072) ^ 131072;
  let setterArgs = 0;
  let isNonSimpleParameterList = 0;
  while (parser.getToken() !== 18) {
    let left = null;
    const { tokenStart } = parser;
    if (parser.getToken() & 143360) {
      if ((context & 1) === 0) {
        if ((parser.getToken() & 36864) === 36864) {
          parser.flags |= 256;
          parser.strictReservedRange ??= [tokenStart, parser.currentLocation];
        }
        if ((parser.getToken() & 537079808) === 537079808) {
          parser.flags |= 512;
        }
      }
      left = parseAndClassifyIdentifier(parser, context, scope, type);
    } else {
      if (parser.getToken() === 2162700) {
        left = parseObjectLiteralOrPattern(parser, context, scope, privateScope, 1, inGroup, 1, type);
      } else if (parser.getToken() === 69271571) {
        left = parseArrayExpressionOrPattern(parser, context, scope, privateScope, 1, inGroup, 1, type);
      } else if (parser.getToken() === 14) {
        left = parseSpreadOrRestElement(parser, context, scope, privateScope, 16, type, 0, inGroup, 1);
      }
      isNonSimpleParameterList = 1;
      if (parser.destructible & (32 | 16))
        parser.report(50);
    }
    if (parser.getToken() === 1077936155) {
      nextToken(parser, context | 32);
      isNonSimpleParameterList = 1;
      const right = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
      left = parser.finishNode({
        type: "AssignmentPattern",
        left,
        right
      }, tokenStart);
    }
    setterArgs++;
    params.push(left);
    if (!consumeOpt(parser, context, 18))
      break;
    if (parser.getToken() === 16) {
      break;
    }
  }
  if (kind & 512 && setterArgs !== 1) {
    parser.report(37, "Setter", "one", "");
  }
  scope?.reportScopeError();
  if (isNonSimpleParameterList)
    parser.flags |= 128;
  consume(parser, context, 16);
  return params;
}
function parseComputedPropertyName(parser, context, privateScope, inGroup) {
  nextToken(parser, context | 32);
  const key = parseExpression(parser, (context | 131072) ^ 131072, privateScope, 1, inGroup, parser.tokenStart);
  consume(parser, context, 20);
  return key;
}
function parseParenthesizedExpression(parser, context, privateScope, canAssign, kind, start, origin) {
  parser.flags = (parser.flags | 128) ^ 128;
  const parenthesesStart = parser.tokenStart;
  nextToken(parser, context | 32 | 262144);
  const scope = parser.createScopeIfLexical()?.createChildScope(512);
  context = (context | 131072) ^ 131072;
  if (consumeOpt(parser, context, 16)) {
    return parseParenthesizedArrow(parser, context, scope, privateScope, [], canAssign, 0, start, origin);
  }
  let destructible = 0;
  const previousAwaitYield = parser.destructible & (256 | 128);
  parser.destructible &= -385;
  const previousFirstAwaitLocation = parser.firstAwaitLocation;
  parser.firstAwaitLocation = null;
  const previousFirstYieldLocation = parser.firstYieldLocation;
  parser.firstYieldLocation = null;
  let expr;
  let expressions = [];
  let isSequence = 0;
  let isNonSimpleParameterList = 0;
  let hasStrictReserved = 0;
  const tokenAfterParenthesesStart = parser.tokenStart;
  parser.assignable = 1;
  while (parser.getToken() !== 16) {
    const { tokenStart, currentLocation } = parser;
    const token = parser.getToken();
    if (token & 143360) {
      scope?.addBlockName(context, parser.tokenValue, 1, tokenStart, currentLocation);
      if ((token & 537079808) === 537079808) {
        isNonSimpleParameterList = 1;
      } else if ((token & 36864) === 36864) {
        hasStrictReserved = 1;
      }
      expr = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, 1, 1, tokenStart, 0);
      if (parser.getToken() === 16 || parser.getToken() === 18) {
        if (parser.assignable & 2) {
          destructible |= 16;
          isNonSimpleParameterList = 1;
        }
      } else {
        if (parser.getToken() === 1077936155) {
          isNonSimpleParameterList = 1;
        } else {
          destructible |= 16;
        }
        expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 1, 0, tokenStart);
        if (parser.getToken() !== 16 && parser.getToken() !== 18) {
          expr = parseAssignmentExpression(parser, context, privateScope, 1, 0, tokenStart, expr);
        }
      }
    } else if ((token & 2097152) === 2097152) {
      expr = token === 2162700 ? parseObjectLiteralOrPattern(parser, context | 262144, scope, privateScope, 0, 1, 0, kind) : parseArrayExpressionOrPattern(parser, context | 262144, scope, privateScope, 0, 1, 0, kind);
      destructible |= parser.destructible;
      isNonSimpleParameterList = 1;
      parser.assignable = 2;
      if (parser.getToken() !== 16 && parser.getToken() !== 18) {
        if (destructible & 8)
          parser.report(124);
        expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 0, tokenStart);
        destructible |= 16;
        if (parser.getToken() !== 16 && parser.getToken() !== 18) {
          expr = parseAssignmentExpression(parser, context, privateScope, 0, 0, tokenStart, expr);
        }
      }
    } else if (token === 14) {
      expr = parseSpreadOrRestElement(parser, context, scope, privateScope, 16, kind, 0, 1, 0);
      if (parser.destructible & 16)
        parser.report(74);
      isNonSimpleParameterList = 1;
      if (isSequence && (parser.getToken() === 16 || parser.getToken() === 18)) {
        expressions.push(expr);
      }
      destructible |= 8;
      break;
    } else {
      destructible |= 16;
      expr = parseExpression(parser, context, privateScope, 1, 1, tokenStart);
      if (isSequence && (parser.getToken() === 16 || parser.getToken() === 18)) {
        expressions.push(expr);
      }
      if (parser.getToken() === 18) {
        if (!isSequence) {
          isSequence = 1;
          expressions = [expr];
        }
      }
      if (isSequence) {
        while (consumeOpt(parser, context | 32, 18)) {
          expressions.push(parseExpression(parser, context, privateScope, 1, 1, parser.tokenStart));
        }
        parser.assignable = 2;
        expr = parser.finishNode({
          type: "SequenceExpression",
          expressions
        }, tokenAfterParenthesesStart);
      }
      consume(parser, context, 16);
      parser.destructible = destructible | previousAwaitYield;
      if (previousFirstAwaitLocation) {
        parser.firstAwaitLocation = previousFirstAwaitLocation;
      }
      if (previousFirstYieldLocation) {
        parser.firstYieldLocation = previousFirstYieldLocation;
      }
      return parser.options.preserveParens ? parser.finishNode({
        type: "ParenthesizedExpression",
        expression: expr
      }, parenthesesStart) : expr;
    }
    if (isSequence && (parser.getToken() === 16 || parser.getToken() === 18)) {
      expressions.push(expr);
    }
    if (!consumeOpt(parser, context | 32, 18))
      break;
    if (!isSequence) {
      isSequence = 1;
      expressions = [expr];
    }
    if (parser.getToken() === 16) {
      destructible |= 8;
      break;
    }
  }
  if (isSequence) {
    parser.assignable = 2;
    expr = parser.finishNode({
      type: "SequenceExpression",
      expressions
    }, tokenAfterParenthesesStart);
  }
  consume(parser, context, 16);
  if (destructible & 16 && destructible & 8)
    parser.report(153);
  destructible |= (parser.destructible & 256 ? 256 : 0) | (parser.destructible & 128 ? 128 : 0);
  if (parser.getToken() === 10) {
    if (destructible & (32 | 16))
      parser.report(49);
    if (context & (2048 | 2) && destructible & 128) {
      const loc = parser.firstAwaitLocation;
      if (loc)
        throw new ParseError(loc.start, loc.end, 31);
      parser.report(31);
    }
    if (context & (1 | 1024) && destructible & 256) {
      const loc = parser.firstYieldLocation;
      if (loc)
        throw new ParseError(loc.start, loc.end, 32);
      parser.report(32);
    }
    if (isNonSimpleParameterList)
      parser.flags |= 128;
    if (hasStrictReserved)
      parser.flags |= 256;
    parser.destructible |= previousAwaitYield;
    if (previousFirstAwaitLocation) {
      parser.firstAwaitLocation = previousFirstAwaitLocation;
    }
    if (previousFirstYieldLocation) {
      parser.firstYieldLocation = previousFirstYieldLocation;
    }
    return parseParenthesizedArrow(parser, context, scope, privateScope, isSequence ? expressions : [expr], canAssign, 0, start, origin);
  }
  if (destructible & 64) {
    parser.report(63);
  }
  if (destructible & 8) {
    parser.report(146);
  }
  parser.destructible = (parser.destructible | 256) ^ 256 | destructible | previousAwaitYield;
  if (previousFirstAwaitLocation) {
    parser.firstAwaitLocation = previousFirstAwaitLocation;
  }
  if (previousFirstYieldLocation) {
    parser.firstYieldLocation = previousFirstYieldLocation;
  }
  return parser.options.preserveParens ? parser.finishNode({
    type: "ParenthesizedExpression",
    expression: expr
  }, parenthesesStart) : expr;
}
function parseIdentifierOrArrow(parser, context, privateScope, allowRegExp = 0, canAssign = 1) {
  const { tokenValue, tokenStart, currentLocation } = parser;
  let isNonSimpleParameterList = 0;
  let hasStrictReserved = 0;
  if ((parser.getToken() & 537079808) === 537079808) {
    isNonSimpleParameterList = 1;
  } else if ((parser.getToken() & 36864) === 36864) {
    hasStrictReserved = 1;
  }
  const expr = parseIdentifier(parser, context, allowRegExp);
  parser.assignable = 1;
  if (parser.getToken() === 10) {
    if (!canAssign)
      parser.report(57);
    const scope = parser.options.lexical ? createArrowHeadParsingScope(parser, context, tokenValue, tokenStart, currentLocation) : void 0;
    if (isNonSimpleParameterList)
      parser.flags |= 128;
    if (hasStrictReserved)
      parser.flags |= 256;
    return parseArrowFunctionExpression(parser, context, scope, privateScope, [expr], 0, tokenStart);
  }
  return expr;
}
function parseArrowFromIdentifier(parser, context, privateScope, value, expr, inNew, canAssign, isAsync, start, origin = 0) {
  if (!canAssign)
    parser.report(57);
  if (inNew)
    parser.report(51);
  parser.flags &= -129;
  const scope = parser.options.lexical ? createArrowHeadParsingScope(parser, context, value, start, parser.currentLocation) : void 0;
  return parseArrowFunctionExpression(parser, context, scope, privateScope, [expr], isAsync, start, origin);
}
function parseParenthesizedArrow(parser, context, scope, privateScope, params, canAssign, isAsync, start, origin = 0) {
  if (!canAssign)
    parser.report(57);
  for (let i = 0; i < params.length; ++i)
    reinterpretToPattern(parser, params[i]);
  return parseArrowFunctionExpression(parser, context, scope, privateScope, params, isAsync, start, origin);
}
function parseArrowFunctionExpression(parser, context, scope, privateScope, params, isAsync, start, origin = 0) {
  if (parser.flags & 1)
    parser.report(48);
  consume(parser, context | 32, 10);
  const modifierFlags = 1024 | 2048 | 8192 | 524288 | 8;
  context = (context | modifierFlags) ^ modifierFlags | (isAsync ? 2048 : 0);
  const expression = parser.getToken() !== 2162700;
  let body;
  scope?.reportScopeError();
  if (expression) {
    parser.flags = (parser.flags | 512 | 256 | 64 | 4096) ^ (512 | 256 | 64 | 4096);
    body = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
  } else {
    scope = scope?.createChildScope(64);
    const modifierFlags2 = 4 | 128 | 131072 | 8;
    body = parseFunctionBody(parser, (context | modifierFlags2) ^ modifierFlags2 | 4096, scope, privateScope, void 0, void 0, 16);
    switch (parser.getToken()) {
      case 69271571:
        if ((parser.flags & 1) === 0) {
          parser.report(118);
        }
        parser.flags |= 8192;
        break;
      case 67108877:
      case 67108991:
      case 67174409:
      case 67174408:
      case 22:
        parser.report(119);
      case 67174411:
        if ((parser.flags & 1) === 0) {
          parser.report(118);
        }
        parser.flags |= 1024;
        break;
    }
    if ((parser.getToken() & 8388608) === 8388608 && (parser.flags & 1) === 0) {
      if (parser.getToken() !== 8673330 || origin !== 32) {
        parser.report(30, KeywordDescTable[parser.getToken() & 255]);
      }
    }
    if ((parser.getToken() & 33619968) === 33619968)
      parser.report(127);
  }
  parser.assignable = 2;
  return parser.finishNode({
    type: "ArrowFunctionExpression",
    params,
    body,
    async: isAsync === 1,
    expression,
    generator: false
  }, start);
}
function parseFormalParametersOrFormalList(parser, context, scope, privateScope, inGroup, kind) {
  consume(parser, context, 67174411);
  parser.flags = (parser.flags | 128) ^ 128;
  parser.strictReservedRange = null;
  parser.firstAwaitLocation = null;
  parser.firstYieldLocation = null;
  const params = [];
  if (consumeOpt(parser, context, 16))
    return params;
  context = (context | 131072) ^ 131072;
  let isNonSimpleParameterList = 0;
  while (parser.getToken() !== 18) {
    let left;
    const { tokenStart } = parser;
    const token = parser.getToken();
    if (token & 143360) {
      if ((context & 1) === 0) {
        if ((token & 36864) === 36864) {
          parser.flags |= 256;
          parser.strictReservedRange ??= [tokenStart, parser.currentLocation];
        }
        if ((token & 537079808) === 537079808) {
          parser.flags |= 512;
        }
      }
      left = parseAndClassifyIdentifier(parser, context, scope, kind | 1);
    } else {
      if (token === 2162700) {
        left = parseObjectLiteralOrPattern(parser, context, scope, privateScope, 1, inGroup, 1, kind);
      } else if (token === 69271571) {
        left = parseArrayExpressionOrPattern(parser, context, scope, privateScope, 1, inGroup, 1, kind);
      } else if (token === 14) {
        left = parseSpreadOrRestElement(parser, context, scope, privateScope, 16, kind, 0, inGroup, 1);
      } else {
        parser.report(30, KeywordDescTable[token & 255]);
      }
      isNonSimpleParameterList = 1;
      if (parser.destructible & (32 | 16)) {
        parser.report(50);
      }
    }
    if (parser.getToken() === 1077936155) {
      nextToken(parser, context | 32);
      isNonSimpleParameterList = 1;
      const right = parseExpression(parser, context, privateScope, 1, inGroup, parser.tokenStart);
      left = parser.finishNode({
        type: "AssignmentPattern",
        left,
        right
      }, tokenStart);
    }
    params.push(left);
    if (!consumeOpt(parser, context, 18))
      break;
    if (parser.getToken() === 16) {
      break;
    }
  }
  if (isNonSimpleParameterList)
    parser.flags |= 128;
  if (isNonSimpleParameterList || context & 1) {
    scope?.reportScopeError();
  }
  consume(parser, context, 16);
  return params;
}
function parseMemberExpressionNoCall(parser, context, privateScope, expr, inGroup, start) {
  const token = parser.getToken();
  if (token & 67108864) {
    if (token === 67108877) {
      nextToken(parser, context | 262144);
      parser.assignable = 1;
      const property = parsePropertyOrPrivatePropertyName(parser, context, privateScope, 1);
      return parseMemberExpressionNoCall(parser, context, privateScope, parser.finishNode({
        type: "MemberExpression",
        object: expr,
        computed: false,
        property,
        optional: false
      }, start), 0, start);
    } else if (token === 69271571) {
      nextToken(parser, context | 32);
      const { tokenStart } = parser;
      const property = parseExpressions(parser, context, privateScope, inGroup, 1, tokenStart);
      consume(parser, context, 20);
      parser.assignable = 1;
      return parseMemberExpressionNoCall(parser, context, privateScope, parser.finishNode({
        type: "MemberExpression",
        object: expr,
        computed: true,
        property,
        optional: false
      }, start), 0, start);
    } else if (token === 67174408 || token === 67174409) {
      parser.assignable = 2;
      return parseMemberExpressionNoCall(parser, context, privateScope, parser.finishNode({
        type: "TaggedTemplateExpression",
        tag: expr,
        quasi: parser.getToken() === 67174408 ? parseTemplate(parser, context | 64, privateScope) : parseTemplateLiteral(parser, context | 64)
      }, start), 0, start);
    }
  }
  return expr;
}
function parseNewExpression(parser, context, privateScope, inGroup) {
  const { tokenStart: start } = parser;
  const id = parseIdentifier(parser, context | 32);
  const { tokenStart } = parser;
  if (consumeOpt(parser, context, 67108877)) {
    if (context & 65536 && parser.getToken() === 209030) {
      parser.assignable = 2;
      return parseMetaProperty(parser, context, id, start);
    }
    parser.report(94);
  }
  parser.assignable = 2;
  if ((parser.getToken() & 16842752) === 16842752) {
    parser.report(65, KeywordDescTable[parser.getToken() & 255]);
  }
  const expr = parsePrimaryExpression(parser, context, privateScope, 2, 1, 0, inGroup, 1, tokenStart);
  context = (context | 131072) ^ 131072;
  const callee = parseMemberExpressionNoCall(parser, context, privateScope, expr, inGroup, tokenStart);
  if (parser.getToken() === 67108991)
    parser.report(170);
  parser.assignable = 2;
  return parser.finishNode({
    type: "NewExpression",
    callee,
    arguments: parser.getToken() === 67174411 ? parseArguments(parser, context, privateScope, inGroup) : []
  }, start);
}
function parseMetaProperty(parser, context, meta, start) {
  const property = parseIdentifier(parser, context);
  return parser.finishNode({
    type: "MetaProperty",
    meta,
    property
  }, start);
}
function parseAsyncArrowAfterIdent(parser, context, privateScope, canAssign, start) {
  if ((parser.getToken() & 255) === (209006 & 255))
    parser.report(31);
  if (context & (1 | 1024) && parser.getToken() === 241771) {
    parser.report(32);
  }
  classifyIdentifier(parser, context, parser.getToken());
  if ((parser.getToken() & 36864) === 36864) {
    parser.flags |= 256;
  }
  return parseArrowFromIdentifier(parser, context & -524289 | 2048, privateScope, parser.tokenValue, parseIdentifier(parser, context), 0, canAssign, 1, start);
}
function parseAsyncArrowOrCallExpression(parser, context, privateScope, callee, canAssign, kind, flags, start) {
  nextToken(parser, context | 32);
  const scope = parser.createScopeIfLexical()?.createChildScope(512);
  const previousFirstAwaitLocation = parser.firstAwaitLocation;
  parser.firstAwaitLocation = null;
  const previousFirstYieldLocation = parser.firstYieldLocation;
  parser.firstYieldLocation = null;
  context = (context | 131072) ^ 131072;
  if (consumeOpt(parser, context, 16)) {
    if (parser.getToken() === 10) {
      if (flags & 1)
        parser.report(48);
      return parseParenthesizedArrow(parser, context, scope, privateScope, [], canAssign, 1, start);
    }
    if (!(context & 1) && parser.options.webcompat) {
      parser.assignable = 4;
    } else {
      parser.assignable = 2;
    }
    if (previousFirstAwaitLocation)
      parser.firstAwaitLocation = previousFirstAwaitLocation;
    if (previousFirstYieldLocation)
      parser.firstYieldLocation = previousFirstYieldLocation;
    return parser.finishNode({
      type: "CallExpression",
      callee,
      arguments: [],
      optional: false
    }, start);
  }
  let destructible = 0;
  let expr;
  let isNonSimpleParameterList = 0;
  parser.destructible = (parser.destructible | 256 | 128) ^ (256 | 128);
  const params = [];
  while (parser.getToken() !== 16) {
    const { tokenStart, currentLocation } = parser;
    const token = parser.getToken();
    if (token & 143360) {
      scope?.addBlockName(context, parser.tokenValue, kind, tokenStart, currentLocation);
      if ((token & 537079808) === 537079808) {
        parser.flags |= 512;
      } else if ((token & 36864) === 36864) {
        parser.flags |= 256;
      }
      expr = parsePrimaryExpression(parser, context, privateScope, kind, 0, 1, 1, 1, tokenStart);
      if (parser.getToken() === 16 || parser.getToken() === 18) {
        if (parser.assignable & 2) {
          destructible |= 16;
          isNonSimpleParameterList = 1;
        }
      } else {
        if (parser.getToken() === 1077936155) {
          isNonSimpleParameterList = 1;
        } else {
          destructible |= 16;
        }
        expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 1, 0, tokenStart);
        if (parser.getToken() !== 16 && parser.getToken() !== 18) {
          expr = parseAssignmentExpression(parser, context, privateScope, 1, 0, tokenStart, expr);
        }
      }
    } else if (token & 2097152) {
      expr = token === 2162700 ? parseObjectLiteralOrPattern(parser, context, scope, privateScope, 0, 1, 0, kind) : parseArrayExpressionOrPattern(parser, context, scope, privateScope, 0, 1, 0, kind);
      destructible |= parser.destructible;
      isNonSimpleParameterList = 1;
      if (parser.getToken() !== 16 && parser.getToken() !== 18) {
        if (destructible & 8)
          parser.report(124);
        expr = parseMemberOrUpdateExpression(parser, context, privateScope, expr, 0, 0, tokenStart);
        destructible |= 16;
        if ((parser.getToken() & 8388608) === 8388608) {
          expr = parseBinaryExpression(parser, context, privateScope, 1, start, 4, token, expr);
        }
        if (consumeOpt(parser, context | 32, 22)) {
          expr = parseConditionalExpression(parser, context, privateScope, expr, start);
        }
      }
    } else if (token === 14) {
      expr = parseSpreadOrRestElement(parser, context, scope, privateScope, 16, kind, 1, 1, 0);
      destructible |= (parser.getToken() === 16 ? 0 : 16) | parser.destructible;
      isNonSimpleParameterList = 1;
    } else {
      expr = parseExpression(parser, context, privateScope, 1, 0, tokenStart);
      destructible = 0;
      params.push(expr);
      while (consumeOpt(parser, context | 32, 18)) {
        params.push(parseExpression(parser, context, privateScope, 1, 0, tokenStart));
      }
      destructible |= parser.assignable;
      consume(parser, context, 16);
      parser.destructible = destructible | 16;
      if (!(context & 1) && parser.options.webcompat) {
        parser.assignable = 4;
      } else {
        parser.assignable = 2;
      }
      if (previousFirstAwaitLocation)
        parser.firstAwaitLocation = previousFirstAwaitLocation;
      if (previousFirstYieldLocation)
        parser.firstYieldLocation = previousFirstYieldLocation;
      return parser.finishNode({
        type: "CallExpression",
        callee,
        arguments: params,
        optional: false
      }, start);
    }
    params.push(expr);
    if (!consumeOpt(parser, context | 32, 18))
      break;
  }
  consume(parser, context, 16);
  destructible |= (parser.destructible & 256 ? 256 : 0) | (parser.destructible & 128 ? 128 : 0);
  if (parser.getToken() === 10) {
    if (destructible & (32 | 16))
      parser.report(27);
    if (parser.flags & 1 || flags & 1)
      parser.report(48);
    if (destructible & 128) {
      const loc = parser.firstAwaitLocation;
      if (loc)
        throw new ParseError(loc.start, loc.end, 31);
      parser.report(31);
    }
    if (context & (1 | 1024) && destructible & 256) {
      const loc = parser.firstYieldLocation;
      if (loc)
        throw new ParseError(loc.start, loc.end, 32);
      parser.report(32);
    }
    if (isNonSimpleParameterList)
      parser.flags |= 128;
    return parseParenthesizedArrow(parser, context | 2048, scope, privateScope, params, canAssign, 1, start);
  }
  if (destructible & 64) {
    parser.report(63);
  }
  if (destructible & 8) {
    parser.report(62);
  }
  if (!(context & 1) && parser.options.webcompat) {
    parser.assignable = 4;
  } else {
    parser.assignable = 2;
  }
  if (previousFirstAwaitLocation)
    parser.firstAwaitLocation = previousFirstAwaitLocation;
  if (previousFirstYieldLocation)
    parser.firstYieldLocation = previousFirstYieldLocation;
  return parser.finishNode({
    type: "CallExpression",
    callee,
    arguments: params,
    optional: false
  }, start);
}
function parseRegExpLiteral(parser, context) {
  const { tokenRaw, tokenRegExp, tokenValue, tokenStart } = parser;
  nextToken(parser, context);
  parser.assignable = 2;
  const node = {
    type: "Literal",
    value: tokenValue,
    regex: tokenRegExp
  };
  if (parser.options.raw) {
    node.raw = tokenRaw;
  }
  return parser.finishNode(node, tokenStart);
}
function parseClassDeclaration(parser, context, scope, privateScope, flags) {
  let start;
  let decorators;
  if (parser.leadingDecorators.decorators.length) {
    start = parser.leadingDecorators.start;
    decorators = [...parser.leadingDecorators.decorators];
    parser.leadingDecorators.decorators.length = 0;
  } else {
    start = parser.tokenStart;
    decorators = parseDecorators(parser, context, privateScope);
  }
  context = (context | 16384 | 1) ^ 16384;
  consume(parser, context, 86094);
  let id = null;
  let superClass = null;
  const { tokenValue, tokenStart, currentLocation } = parser;
  if (parser.getToken() & 4096 && parser.getToken() !== 20565) {
    if (isStrictReservedWord(parser, context, parser.getToken())) {
      parser.report(120);
    }
    if ((parser.getToken() & 537079808) === 537079808) {
      parser.report(121);
    }
    if (scope) {
      scope.addBlockName(context, tokenValue, 32, tokenStart, currentLocation);
      if (flags) {
        if (flags & 2) {
          parser.declareUnboundVariable(tokenValue);
        }
      }
    }
    id = parseIdentifier(parser, context);
  } else {
    if ((flags & 1) === 0)
      parser.report(39, "Class");
  }
  let inheritedContext = context;
  if (consumeOpt(parser, context | 32, 20565)) {
    superClass = parseLeftHandSideExpression(parser, context, privateScope, 0, 0, 0);
    inheritedContext |= 512;
  } else {
    inheritedContext = (inheritedContext | 512) ^ 512;
  }
  const body = parseClassBody(parser, inheritedContext, context, scope, privateScope, 2, 0, 8);
  return parser.finishNode({
    type: "ClassDeclaration",
    id,
    superClass,
    body,
    ...parser.features & 1 ? { decorators } : null
  }, start);
}
function parseClassExpression(parser, context, privateScope, inGroup, start) {
  let id = null;
  let superClass = null;
  const decorators = parseDecorators(parser, context, privateScope);
  context = (context | 1 | 16384) ^ 16384;
  consume(parser, context, 86094);
  if (parser.getToken() & 4096 && parser.getToken() !== 20565) {
    if (isStrictReservedWord(parser, context, parser.getToken()))
      parser.report(120);
    if ((parser.getToken() & 537079808) === 537079808) {
      parser.report(121);
    }
    id = parseIdentifier(parser, context);
  }
  let inheritedContext = context;
  if (consumeOpt(parser, context | 32, 20565)) {
    superClass = parseLeftHandSideExpression(parser, context, privateScope, 0, inGroup, 0);
    inheritedContext |= 512;
  } else {
    inheritedContext = (inheritedContext | 512) ^ 512;
  }
  const body = parseClassBody(parser, inheritedContext, context, void 0, privateScope, 2, inGroup);
  parser.assignable = 2;
  return parser.finishNode({
    type: "ClassExpression",
    id,
    superClass,
    body,
    ...parser.features & 1 ? { decorators } : null
  }, start);
}
function parseDecorators(parser, context, privateScope) {
  const list = [];
  if (parser.features & 1) {
    while (parser.getToken() === 133) {
      list.push(parseDecorator(parser, context, privateScope));
    }
  }
  return list;
}
function parseDecorator(parser, context, privateScope) {
  const start = parser.tokenStart;
  nextToken(parser, context | 32);
  const expressionStart = parser.tokenStart;
  let expression;
  if (parser.getToken() === 67174411) {
    expression = parsePrimaryExpression(parser, context, privateScope, 2, 0, 1, 0, 1, start);
  } else {
    const token = parser.getToken();
    if ((token & 143360) !== 143360 && !isValidIdentifier(context, token) || context & 1 && (token & 36864) === 36864) {
      parser.report(30, KeywordDescTable[token & 255]);
    }
    if (token === 209006 && context & (2048 | 2)) {
      parser.report(112);
    }
    if (token === 241771 && context & 1024) {
      parser.report(97, "yield");
    }
    let memberExpression = parseIdentifier(parser, context);
    while (parser.getToken() === 67108877) {
      nextToken(parser, (context | 262144 | 8) ^ 8);
      const property = parsePropertyOrPrivatePropertyName(parser, context, privateScope, 1);
      memberExpression = parser.finishNode({
        type: "MemberExpression",
        object: memberExpression,
        computed: false,
        property,
        optional: false
      }, expressionStart);
    }
    expression = memberExpression;
    if (parser.getToken() === 67174411) {
      const args = parseArguments(parser, context, privateScope, 0);
      expression = parser.finishNode({
        type: "CallExpression",
        callee: memberExpression,
        arguments: args,
        optional: false
      }, expressionStart);
    }
  }
  return parser.finishNode({
    type: "Decorator",
    expression
  }, start);
}
function parseClassBody(parser, context, inheritedContext, scope, parentScope, kind, inGroup, origin = 0) {
  const { tokenStart } = parser;
  const privateScope = parser.createPrivateScopeIfLexical(parentScope);
  consume(parser, context | 32, 2162700);
  const modifierFlags = 131072 | 524288;
  context = (context | modifierFlags) ^ modifierFlags;
  const hasConstr = parser.flags & 32;
  parser.flags = (parser.flags | 32) ^ 32;
  const body = [];
  while (parser.getToken() !== 1074790415) {
    const decoratorStart = parser.tokenStart;
    const decorators = parseDecorators(parser, context, privateScope);
    if (decorators.length > 0 && parser.tokenValue === "constructor") {
      parser.report(111);
    }
    if (parser.getToken() === 1074790415)
      parser.report(110);
    if (consumeOpt(parser, context, 1074790417)) {
      if (decorators.length > 0)
        parser.report(122);
      continue;
    }
    body.push(parseClassElementList(parser, context, scope, privateScope, inheritedContext, kind, decorators, 0, inGroup, decorators.length > 0 ? decoratorStart : parser.tokenStart));
  }
  consume(parser, origin & 8 ? context | 32 : context, 1074790415);
  privateScope?.validatePrivateIdentifierRefs();
  parser.flags = parser.flags & -33 | hasConstr;
  return parser.finishNode({
    type: "ClassBody",
    body
  }, tokenStart);
}
function parseClassElementList(parser, context, scope, privateScope, inheritedContext, type, decorators, isStatic, inGroup, start) {
  let kind = isStatic ? 32 : 0;
  let key = null;
  const token = parser.getToken();
  if (token & (143360 | 36864) || token === -2147483527) {
    key = parseIdentifier(parser, context);
    switch (token) {
      case 36970:
        if (!isStatic && parser.getToken() !== 67174411 && (parser.getToken() & 1048576) !== 1048576 && parser.getToken() !== 1077936155) {
          return parseClassElementList(parser, context, scope, privateScope, inheritedContext, type, decorators, 1, inGroup, start);
        }
        break;
      case 209005:
        if (parser.getToken() !== 67174411 && (parser.flags & 1) === 0) {
          if ((parser.getToken() & 1073741824) === 1073741824) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          kind |= 16 | (optionalBit(parser, context, 8391476) ? 8 : 0);
        }
        break;
      case 209008:
        if (parser.getToken() !== 67174411) {
          if (parser.getToken() === 8391476 && parser.flags & 1) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          if ((parser.getToken() & 1073741824) === 1073741824) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          kind |= 256;
        }
        break;
      case 209009:
        if (parser.getToken() !== 67174411) {
          if (parser.getToken() === 8391476 && parser.flags & 1) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          if ((parser.getToken() & 1073741824) === 1073741824) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          kind |= 512;
        }
        break;
      case 209010:
        if (parser.getToken() !== 67174411 && (parser.flags & 1) === 0) {
          if ((parser.getToken() & 1073741824) === 1073741824) {
            return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
          }
          if (parser.features & 1)
            kind |= 1024;
        }
        break;
    }
  } else if (token === 69271571) {
    kind |= 2;
    key = parseComputedPropertyName(parser, inheritedContext, privateScope, inGroup);
  } else if ((token & 134217728) === 134217728) {
    key = parseLiteral(parser, context);
  } else if (token === 8391476) {
    kind |= 8;
    nextToken(parser, context);
  } else if (parser.getToken() === 131) {
    kind |= 8192;
    key = parsePrivateIdentifier(parser, context | 16, privateScope, 768);
  } else if ((parser.getToken() & 1073741824) === 1073741824) {
    kind |= 128;
  } else if (isStatic && token === 2162700) {
    if (decorators.length > 0)
      parser.report(182);
    return parseStaticBlock(parser, context | 16, scope, privateScope, start);
  } else if (token === -2147483526) {
    key = parseIdentifier(parser, context);
  } else {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
  if (kind & (8 | 16 | 768 | 1024)) {
    if (parser.getToken() & 143360 || parser.getToken() === -2147483527 || parser.getToken() === -2147483526) {
      key = parseIdentifier(parser, context);
    } else if ((parser.getToken() & 134217728) === 134217728) {
      key = parseLiteral(parser, context);
    } else if (parser.getToken() === 69271571) {
      kind |= 2;
      key = parseComputedPropertyName(parser, inheritedContext, privateScope, 0);
    } else if (parser.getToken() === 131) {
      kind |= 8192;
      key = parsePrivateIdentifier(parser, context, privateScope, kind);
    } else
      parser.report(137);
  }
  if ((kind & 2) === 0) {
    const keyName = key?.type === "Identifier" ? key.name : key?.type === "Literal" ? key.value : null;
    if (keyName === "constructor") {
      if (parser.getToken() !== 67174411) {
        parser.report(131);
      } else if ((kind & 32) === 0) {
        if (kind & (768 | 16 | 128 | 8)) {
          parser.report(53, "accessor");
        } else if ((context & 512) === 0) {
          if (parser.flags & 32)
            parser.report(54);
          else
            parser.flags |= 32;
        }
      }
      kind |= 64;
    } else if ((kind & 8192) === 0 && kind & 32 && keyName === "prototype") {
      parser.report(52);
    }
  }
  if (kind & 1024 || parser.getToken() !== 67174411 && (kind & 768) === 0) {
    return parsePropertyDefinition(parser, context, privateScope, key, kind, decorators, start);
  }
  const value = parseMethodDefinition(parser, context | 16, privateScope, kind, inGroup, parser.tokenStart);
  return parser.finishNode({
    type: "MethodDefinition",
    kind: (kind & 32) === 0 && kind & 64 ? "constructor" : kind & 256 ? "get" : kind & 512 ? "set" : "method",
    static: (kind & 32) > 0,
    computed: (kind & 2) > 0,
    key,
    value,
    ...parser.features & 1 ? { decorators } : null
  }, start);
}
function parsePrivateIdentifier(parser, context, privateScope, kind) {
  const { tokenStart } = parser;
  nextToken(parser, context);
  const { tokenValue } = parser;
  if (tokenValue === "constructor")
    parser.report(130);
  if (parser.options.lexical) {
    if (!privateScope)
      parser.report(4, tokenValue);
    if (kind) {
      privateScope.addPrivateIdentifier(tokenValue, kind);
    } else {
      privateScope.addPrivateIdentifierRef(tokenValue);
    }
  }
  nextToken(parser, context);
  return parser.finishNode({
    type: "PrivateIdentifier",
    name: tokenValue
  }, tokenStart);
}
function parsePropertyDefinition(parser, context, privateScope, key, state, decorators, start) {
  let value = null;
  if (state & 8)
    parser.report(0);
  if (state & 16) {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
  if (parser.getToken() === 1077936155) {
    nextToken(parser, context | 32);
    const { tokenStart } = parser;
    if (parser.getToken() === 537079928)
      parser.report(121);
    const modifierFlags = 1024 | 2048 | 8 | 8192 | 32768 | ((state & 64) === 0 ? 512 | 16384 : 0);
    context = (context | modifierFlags) ^ modifierFlags | (state & 8 ? 1024 : 0) | (state & 16 ? 2048 : 0) | (state & 64 ? 16384 : 0) | 256 | 65536;
    value = parsePrimaryExpression(parser, context | 16, privateScope, 2, 0, 1, 0, 1, tokenStart, 0, 1);
    if ((parser.getToken() & 1073741824) !== 1073741824 || (parser.getToken() & 4194304) === 4194304) {
      value = parseMemberOrUpdateExpression(parser, context | 16, privateScope, value, 0, 0, tokenStart);
      value = parseAssignmentExpression(parser, context | 16, privateScope, 0, 0, tokenStart, value);
    }
  }
  matchOrInsertSemicolon(parser, context);
  return parser.finishNode({
    type: state & 1024 ? "AccessorProperty" : "PropertyDefinition",
    key,
    value,
    static: (state & 32) > 0,
    computed: (state & 2) > 0,
    ...parser.features & 1 ? { decorators } : null
  }, start);
}
function parseBindingPattern(parser, context, scope, privateScope, kind, origin = 0) {
  if (parser.getToken() & 143360 || (context & 1) === 0 && parser.getToken() === -2147483526)
    return parseAndClassifyIdentifier(parser, context, scope, kind, origin);
  if ((parser.getToken() & 2097152) !== 2097152)
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  const left = parser.getToken() === 69271571 ? parseArrayExpressionOrPattern(parser, context, scope, privateScope, 1, 0, 1, kind, origin) : parseObjectLiteralOrPattern(parser, context, scope, privateScope, 1, 0, 1, kind, origin);
  if (parser.destructible & 16)
    parser.report(50);
  if (parser.destructible & 32)
    parser.report(50);
  return left;
}
function parseAndClassifyIdentifier(parser, context, scope, kind, origin = 0) {
  const token = parser.getToken();
  if (context & 1) {
    if ((token & 537079808) === 537079808) {
      parser.report(121);
    } else if ((token & 36864) === 36864 || token === -2147483526) {
      parser.report(120);
    }
  }
  if ((token & 20480) === 20480) {
    parser.report(102);
  }
  if (token === 241771) {
    if (context & 1024)
      parser.report(32);
    if (context & 2)
      parser.report(113);
  }
  if ((token & 255) === (241737 & 255)) {
    if (kind & (8 | 16))
      parser.report(100);
  }
  if (token === 209006) {
    if (context & 2048)
      parser.report(178);
    if (context & 2)
      parser.report(112);
  }
  const { tokenValue, tokenStart, currentLocation } = parser;
  nextToken(parser, context);
  scope?.addVarOrBlock(context, tokenValue, kind, tokenStart, currentLocation, origin);
  return parser.finishNode({
    type: "Identifier",
    name: tokenValue
  }, tokenStart);
}
function parseJSXRootElementOrFragment(parser, context, privateScope, inJSXChild, start) {
  if (!inJSXChild)
    consume(parser, context, 8456256);
  if (parser.getToken() === 8390721) {
    const openingFragment = parseJSXOpeningFragment(parser, start);
    const [children2, closingFragment] = parseJSXChildrenAndClosingFragment(parser, context, privateScope, inJSXChild);
    return parser.finishNode({
      type: "JSXFragment",
      openingFragment,
      children: children2,
      closingFragment
    }, start);
  }
  if (parser.getToken() === 8457014)
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  let closingElement = null;
  let children = [];
  const openingElement = parseJSXOpeningElementOrSelfCloseElement(parser, context, privateScope, inJSXChild, start);
  if (!openingElement.selfClosing) {
    [children, closingElement] = parseJSXChildrenAndClosingElement(parser, context, privateScope, inJSXChild);
    const close = isEqualTagName(closingElement.name);
    if (isEqualTagName(openingElement.name) !== close)
      parser.report(157, close);
  }
  return parser.finishNode({
    type: "JSXElement",
    children,
    openingElement,
    closingElement
  }, start);
}
function parseJSXOpeningFragment(parser, start) {
  nextJSXToken(parser);
  return parser.finishNode({
    type: "JSXOpeningFragment"
  }, start);
}
function parseJSXClosingElement(parser, context, inJSXChild, start) {
  consume(parser, context, 8457014);
  const name = parseJSXElementName(parser, context);
  if (parser.getToken() !== 8390721) {
    parser.report(25, KeywordDescTable[8390721 & 255]);
  }
  if (inJSXChild) {
    nextJSXToken(parser);
  } else {
    nextToken(parser, context);
  }
  return parser.finishNode({
    type: "JSXClosingElement",
    name
  }, start);
}
function parseJSXClosingFragment(parser, context, inJSXChild, start) {
  consume(parser, context | 1048576, 8457014);
  if (parser.getToken() !== 8390721) {
    parser.report(25, KeywordDescTable[8390721 & 255]);
  }
  if (inJSXChild) {
    nextJSXToken(parser);
  } else {
    nextToken(parser, context);
  }
  return parser.finishNode({
    type: "JSXClosingFragment"
  }, start);
}
function parseJSXChildrenAndClosingElement(parser, context, privateScope, inJSXChild) {
  const children = [];
  while (true) {
    const child = parseJSXChildOrClosingElement(parser, context, privateScope, inJSXChild);
    if (child.type === "JSXClosingElement") {
      return [children, child];
    }
    children.push(child);
  }
}
function parseJSXChildrenAndClosingFragment(parser, context, privateScope, inJSXChild) {
  const children = [];
  while (true) {
    const child = parseJSXChildOrClosingFragment(parser, context, privateScope, inJSXChild);
    if (child.type === "JSXClosingFragment") {
      return [children, child];
    }
    children.push(child);
  }
}
function parseJSXChildOrClosingElement(parser, context, privateScope, inJSXChild) {
  if (parser.getToken() === 138)
    return parseJSXText(parser);
  if (parser.getToken() === 2162700)
    return parseJSXExpressionContainer(parser, context, privateScope, 1, 0);
  if (parser.getToken() === 8456256) {
    const { tokenStart } = parser;
    nextToken(parser, context);
    if (parser.getToken() === 8457014)
      return parseJSXClosingElement(parser, context, inJSXChild, tokenStart);
    return parseJSXRootElementOrFragment(parser, context, privateScope, 1, tokenStart);
  }
  parser.report(0);
}
function parseJSXChildOrClosingFragment(parser, context, privateScope, inJSXChild) {
  if (parser.getToken() === 138)
    return parseJSXText(parser);
  if (parser.getToken() === 2162700)
    return parseJSXExpressionContainer(parser, context, privateScope, 1, 0);
  if (parser.getToken() === 8456256) {
    const { tokenStart } = parser;
    nextToken(parser, context);
    if (parser.getToken() === 8457014)
      return parseJSXClosingFragment(parser, context, inJSXChild, tokenStart);
    return parseJSXRootElementOrFragment(parser, context, privateScope, 1, tokenStart);
  }
  parser.report(0);
}
function parseJSXText(parser) {
  const start = parser.tokenStart;
  nextJSXToken(parser);
  const node = {
    type: "JSXText",
    value: parser.tokenValue
  };
  if (parser.options.raw) {
    node.raw = parser.tokenRaw;
  }
  return parser.finishNode(node, start);
}
function parseJSXOpeningElementOrSelfCloseElement(parser, context, privateScope, inJSXChild, start) {
  if ((parser.getToken() & 143360) !== 143360 && (parser.getToken() & 4096) !== 4096)
    parser.report(0);
  const tagName = parseJSXElementName(parser, context);
  const attributes = parseJSXAttributes(parser, context, privateScope);
  const selfClosing = parser.getToken() === 8457014;
  if (selfClosing)
    consume(parser, context | 1048576, 8457014);
  if (parser.getToken() !== 8390721) {
    parser.report(25, KeywordDescTable[8390721 & 255]);
  }
  if (inJSXChild || !selfClosing) {
    nextJSXToken(parser);
  } else {
    nextToken(parser, context);
  }
  return parser.finishNode({
    type: "JSXOpeningElement",
    name: tagName,
    attributes,
    selfClosing
  }, start);
}
function parseJSXElementName(parser, context) {
  const { tokenStart } = parser;
  rescanJSXIdentifier(parser);
  let key = parseJSXIdentifier(parser, context);
  if (parser.getToken() === 21)
    return parseJSXNamespacedName(parser, context, key, tokenStart);
  while (consumeOpt(parser, context, 67108877)) {
    rescanJSXIdentifier(parser);
    key = parseJSXMemberExpression(parser, context, key, tokenStart);
  }
  return key;
}
function parseJSXMemberExpression(parser, context, object, start) {
  const property = parseJSXIdentifier(parser, context);
  return parser.finishNode({
    type: "JSXMemberExpression",
    object,
    property
  }, start);
}
function parseJSXAttributes(parser, context, privateScope) {
  const attributes = [];
  while (parser.getToken() !== 8457014 && parser.getToken() !== 8390721 && parser.getToken() !== 1048576) {
    attributes.push(parseJsxAttribute(parser, context, privateScope));
  }
  return attributes;
}
function parseJSXSpreadAttribute(parser, context, privateScope) {
  const start = parser.tokenStart;
  nextToken(parser, context);
  consume(parser, context, 14);
  const expression = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
  consume(parser, context, 1074790415);
  return parser.finishNode({
    type: "JSXSpreadAttribute",
    argument: expression
  }, start);
}
function parseJsxAttribute(parser, context, privateScope) {
  const { tokenStart } = parser;
  if (parser.getToken() === 2162700)
    return parseJSXSpreadAttribute(parser, context, privateScope);
  rescanJSXIdentifier(parser);
  let value = null;
  let name = parseJSXIdentifier(parser, context);
  if (parser.getToken() === 21) {
    name = parseJSXNamespacedName(parser, context, name, tokenStart);
  }
  if (parser.getToken() === 1077936155) {
    const token = scanJSXAttributeValue(parser, context);
    switch (token) {
      case 134283267:
        value = parseLiteral(parser, context);
        break;
      case 8456256:
        value = parseJSXRootElementOrFragment(parser, context, privateScope, 0, parser.tokenStart);
        break;
      case 2162700:
        value = parseJSXExpressionContainer(parser, context, privateScope, 0, 1);
        break;
      default:
        parser.report(156);
    }
  }
  return parser.finishNode({
    type: "JSXAttribute",
    value,
    name
  }, tokenStart);
}
function parseJSXNamespacedName(parser, context, namespace, start) {
  consume(parser, context, 21);
  rescanJSXIdentifier(parser);
  const name = parseJSXIdentifier(parser, context);
  return parser.finishNode({
    type: "JSXNamespacedName",
    namespace,
    name
  }, start);
}
function parseJSXExpressionContainer(parser, context, privateScope, inJSXChild, isAttr) {
  const { tokenStart: start } = parser;
  nextToken(parser, context | 32);
  const { tokenStart } = parser;
  if (parser.getToken() === 14)
    return parseJSXSpreadChild(parser, context, privateScope, start);
  let expression;
  if (parser.getToken() === 1074790415) {
    if (isAttr)
      parser.report(159);
    expression = parseJSXEmptyExpression(parser, {
      index: parser.startIndex,
      line: parser.startLine,
      column: parser.startColumn
    });
  } else {
    expression = parseExpression(parser, context, privateScope, 1, 0, tokenStart);
  }
  if (parser.getToken() !== 1074790415) {
    parser.report(25, KeywordDescTable[1074790415 & 255]);
  }
  if (inJSXChild) {
    nextJSXToken(parser);
  } else {
    nextToken(parser, context);
  }
  return parser.finishNode({
    type: "JSXExpressionContainer",
    expression
  }, start);
}
function parseJSXSpreadChild(parser, context, privateScope, start) {
  consume(parser, context, 14);
  const expression = parseExpression(parser, context, privateScope, 1, 0, parser.tokenStart);
  consume(parser, context, 1074790415);
  return parser.finishNode({
    type: "JSXSpreadChild",
    expression
  }, start);
}
function parseJSXEmptyExpression(parser, start) {
  return parser.finishNode({
    type: "JSXEmptyExpression"
  }, start, parser.tokenStart);
}
function parseJSXIdentifier(parser, context) {
  const start = parser.tokenStart;
  if (!(parser.getToken() & 143360)) {
    parser.report(30, KeywordDescTable[parser.getToken() & 255]);
  }
  const { tokenValue } = parser;
  nextToken(parser, context | 1048576);
  return parser.finishNode({
    type: "JSXIdentifier",
    name: tokenValue
  }, start);
}
function parseScript(source, options) {
  return parseSource(source, { ...options, sourceType: "script" });
}
function parseModule(source, options) {
  return parseSource(source, { ...options, sourceType: "module" });
}
var version$1, packageJson, unicodeLookup, isIDContinue, isIDStart, CharTypes, isIdStart, isIdPart, CommentTypes, errorMessages, ParseError, KeywordDescTable, descKeywordTable, keywordLengths, minKeywordLength, maxKeywordLength, RegexState, RegexFlags, TokenLookup, entities, nextFeatures, PrivateScope, Scope, Parser, version2;
var init_meriyah = __esm({
  "node_modules/meriyah/dist/meriyah.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    version$1 = "7.4.3";
    packageJson = {
      version: version$1
    };
    unicodeLookup = ((compressed, lookup) => {
      const result = new Uint32Array(69632);
      let index = 0;
      let subIndex = 0;
      while (index < 2661) {
        const inst = compressed[index++];
        if (inst < 0) {
          subIndex -= inst;
        } else {
          let code = compressed[index++];
          if (inst & 2)
            code = lookup[code];
          if (inst & 1) {
            result.fill(code, subIndex, subIndex += compressed[index++]);
          } else {
            result[subIndex++] = code;
          }
        }
      }
      return result;
    })([-1, 2, 23, 2, 24, 2, 5, -1, 0, 77595648, 3, 42, 2, 3, 0, 14, 2, 60, 2, 61, 3, 0, 3, 0, 3168796671, 0, 4294956992, 2, 1, 2, 0, 2, 39, 3, 0, 4, 0, 4294966523, 3, 0, 4, 2, 15, 2, 62, 2, 0, 0, 4294842879, 0, 3221225471, 0, 4294902710, 2, 63, 0, 134152192, 3, 0, 2, 0, 4294951935, 3, 0, 2, 0, 2683305983, 0, 2684354047, 2, 16, 2, 0, 0, 4294961151, 3, 0, 2, 2, 17, 2, 0, 0, 608174079, 2, 0, 2, 56, 2, 7, 2, 6, 0, 4286643967, 3, 0, 2, 2, 1, 3, 0, 3, 0, 4294901711, 2, 38, 0, 4089839103, 0, 2961209759, 0, 1342439375, 0, 4294543342, 0, 3547201023, 0, 1577204103, 0, 4194240, 0, 4294688750, 2, 2, 0, 80831, 0, 4261478351, 0, 4294549486, 2, 2, 0, 2969057695, 0, 196559, 0, 3594373100, 0, 3288319768, 0, 8469959, 0, 65472, 2, 3, 0, 4093640191, 0, 929054175, 0, 65487, 0, 4294828015, 0, 4092591615, 0, 1885355487, 0, 982991, 2, 3, 2, 0, 0, 2163244511, 0, 4227923919, 0, 4236247022, 2, 68, 0, 4284449919, 0, 851904, 2, 4, 2, 12, 0, 67076095, -1, 2, 69, 0, 1073741743, 0, 4093607775, -1, 0, 50331649, 0, 3265266687, 2, 32, 0, 4294844415, 0, 4278190047, 2, 18, 2, 139, -1, 3, 0, 2, 2, 28, 2, 0, 2, 10, 2, 0, 2, 14, 2, 20, 3, 0, 10, 2, 71, 2, 0, 2, 72, 2, 73, 2, 74, 2, 0, 2, 75, 2, 0, 2, 11, 0, 261632, 2, 22, 3, 0, 2, 2, 13, 2, 4, 3, 0, 18, 2, 76, 2, 5, 3, 0, 2, 2, 77, 0, 2151677951, 2, 26, 2, 9, 0, 909311, 3, 0, 2, 0, 814743551, 2, 64, 0, 67090432, 3, 0, 2, 2, 40, 2, 0, 2, 6, 2, 0, 2, 29, 2, 8, 0, 268374015, 2, 109, 2, 48, 2, 0, 2, 78, 0, 134153215, -1, 2, 7, 2, 0, 2, 8, 0, 2684354559, 0, 67044351, 0, 3221160064, 2, 0, 2, 27, 3, 0, 2, 2, 50, 0, 1046528, 3, 0, 3, 2, 9, 2, 0, 2, 127, 0, 4294960127, 2, 10, 2, 6, 2, 11, 0, 4294377472, 2, 12, 3, 0, 16, 2, 13, 2, 0, 2, 80, 2, 10, 2, 0, 2, 81, 2, 82, 2, 83, 0, 12288, 2, 51, 0, 1048577, 2, 84, 2, 85, -1, 0, 536805376, 0, 131042, 2, 86, 2, 87, 2, 88, 2, 0, 2, 33, -83, 3, 0, 7, 0, 1046559, 2, 0, 2, 14, 2, 0, 0, 2147516671, 2, 19, 3, 89, 2, 2, 0, -16, 2, 90, 0, 524222462, 2, 4, 2, 0, 0, 4269801471, 2, 4, 3, 0, 2, 2, 25, 2, 15, 3, 0, 2, 2, 57, 2, 0, -1, 2, 16, -16, 3, 0, 206, -2, 3, 0, 692, 2, 70, -1, 2, 16, 2, 10, 3, 0, 8, 2, 92, 2, 133, 2, 0, 0, 3220242431, 3, 0, 3, 2, 17, 2, 93, 2, 94, 3, 0, 2, 2, 95, 2, 0, 2, 10, 2, 96, 2, 0, 0, 4351, 2, 0, 2, 9, 3, 0, 2, 0, 67043391, 0, 3909091327, 2, 0, 2, 21, 2, 9, 2, 18, 3, 0, 2, 0, 67076097, 2, 8, 2, 0, 2, 19, 0, 67059711, 0, 4236247039, 3, 0, 2, 0, 939524103, 0, 8191999, 2, 100, 2, 101, 2, 20, 2, 102, 3, 0, 3, 0, 67057663, 3, 0, 349, 2, 47, 2, 103, 2, 7, -264, 3, 0, 11, 2, 21, 3, 0, 2, 2, 31, -1, 0, 3774349439, 2, 104, 2, 105, 3, 0, 2, 2, 17, 2, 106, 3, 0, 10, 2, 10, 2, 16, 2, 0, 2, 44, 2, 0, 2, 30, 2, 107, 2, 22, 0, 1638399, 0, 57344, 2, 108, 3, 0, 3, 2, 18, 2, 23, 2, 24, 2, 5, 2, 25, 2, 0, 2, 8, 2, 110, -1, 2, 111, 2, 112, 2, 113, -1, 3, 0, 3, 2, 12, -2, 2, 0, 2, 26, -3, 0, 536870912, -4, 2, 18, 2, 0, 2, 27, 0, 1, 2, 0, 2, 55, 2, 6, 2, 12, 2, 10, 2, 0, 2, 114, -1, 3, 0, 4, 2, 10, 2, 28, 2, 115, 2, 7, 2, 0, 2, 116, 2, 0, 2, 117, 2, 118, 2, 119, 2, 0, 2, 9, 3, 0, 9, 2, 19, 2, 29, 2, 30, 2, 120, 2, 46, -2, 2, 121, 2, 122, 2, 29, 2, 19, 2, 8, -2, 2, 123, 2, 29, 3, 31, 2, -1, 2, 0, 2, 37, -2, 0, 4277137519, 0, 2269118463, -1, 3, 18, 2, -1, 2, 32, 2, 36, 2, 0, 3, 29, 2, 2, 34, 2, 17, -3, 3, 0, 2, 2, 33, -1, 2, 0, 2, 34, 2, 0, 2, 34, 2, 0, 2, 45, 2, 0, 0, 4294950463, 2, 35, -7, 2, 0, 0, 203775, 0, 4261476604, 2, 53, 2, 18, 2, 41, 2, 27, 2, 16, 2, 35, 2, 16, 2, 124, 2, 19, 3, 0, 2, 2, 36, 0, 2151677888, 2, 0, 2, 12, 0, 4294901764, 2, 149, 2, 0, 2, 52, 0, 4294902e3, 0, 5242879, 3, 0, 2, 0, 402644511, -1, 2, 128, 2, 37, 0, 3, -1, 2, 129, 2, 130, 2, 0, 0, 67045375, 2, 38, 0, 4226678271, 0, 3766565279, 0, 2039759, 2, 132, 2, 39, 0, 1046437, 0, 6, 3, 0, 2, 0, 3288270847, 0, 3, 3, 0, 2, 0, 67043519, -5, 2, 0, 0, 4282384383, 0, 1056964609, -1, 3, 0, 2, 0, 67043345, -1, 2, 0, 2, 40, 2, 28, 2, 79, 2, 11, 2, 58, 2, 36, -5, 2, 0, 2, 12, -3, 3, 0, 2, 0, 2147484671, 2, 134, 0, 4190109695, 2, 49, -2, 2, 135, 0, 4244635647, 0, 27, 2, 0, 2, 8, 2, 41, 2, 0, 2, 65, 2, 16, 2, 0, 2, 40, 2, 136, -2, 2, 30, -2, 2, 0, 2, 43, 2, 54, 2, 42, 2, 43, 2, 137, 2, 44, 0, 8388351, -2, 2, 138, 0, 3028287487, 2, 45, 2, 140, 0, 33259519, 2, 28, 2, 7, 2, 125, -7, 2, 19, 2, 46, 0, 3355443199, 0, 134152199, -2, 2, 66, -2, 3, 0, 28, 2, 31, -3, 3, 0, 3, 2, 141, 3, 0, 6, 2, 47, 3, 0, 9, 2, 36, -71, 2, 16, 3, 0, 2, 2, 27, 3, 0, 33, 2, 22, 2, 29, 3, 0, 124, 2, 12, 3, 0, 18, 2, 36, -213, 2, 0, 2, 31, -54, 3, 0, 17, 2, 40, 2, 8, 2, 28, 2, 0, 2, 8, 2, 28, 2, 48, 2, 0, 2, 19, 2, 49, 2, 142, 2, 22, -13, 2, 0, 2, 50, -6, 3, 0, 2, -1, 2, 143, 2, 9, -1, 3, 0, 2, 0, 4294936575, 2, 0, 0, 4294934783, -2, 0, 8323099, 3, 0, 230, 2, 12, 2, 51, 2, 0, 0, 1, -2, 3, 0, 3, 2, 34, 3, 0, 28, 2, 17, 2, 0, 2, 34, -240, 2, 144, 3, 0, 9, 2, 145, 2, 146, 2, 147, 3, 0, 11, 2, 7, -72, 3, 0, 3, 2, 148, 0, 1677656575, -130, 2, 23, -16, 2, 0, 2, 21, 2, 36, -14, 0, 384, -1, 0, 4161266656, 0, 4071, 0, 15360, -4, 0, 2550595612, -1, 0, 3, -11, 3, 0, 2, 2, 52, 2, 0, 2, 150, 2, 151, 2, 59, 2, 0, 2, 152, 2, 153, 2, 154, 3, 0, 10, 2, 155, 2, 156, 2, 20, 3, 52, 2, 3, 53, 2, 3, 54, 2, 0, 4294954999, 2, 0, -16, 2, 0, 2, 91, 2, 0, 0, 2105343, 0, 4160749584, 0, 65534, -34, 3, 0, 4, 2, 158, -1, 2, 55, 2, 0, 0, 4194303871, 0, 4294903771, 2, 0, 2, 56, 2, 99, -3, 2, 0, 0, 1073684479, 0, 17407, -9, 2, 16, 2, 57, 2, 0, 2, 31, -14, 2, 16, 2, 31, -6, 2, 16, 2, 12, -6, 2, 8, 0, 3225419775, -7, 2, 159, 3, 0, 6, 0, 8323103, -1, 3, 0, 2, 2, 58, -37, 2, 59, 2, 160, 2, 161, 2, 162, 2, 163, 2, 164, -105, 2, 23, -32, 3, 0, 1335, -1, 3, 0, 136, 2, 8, 3, 0, 180, 2, 21, 3, 0, 233, 2, 165, 3, 0, 18, 2, 10, -77, 3, 0, 16, 2, 10, -47, 3, 0, 154, 2, 6, 3, 0, 264, 2, 31, -1244, 3, 0, 354, -20518, 3, 0, 7, 2, 22, -6130, 3, 5, 2, -1, 0, 69207040, 3, 42, 2, 3, 0, 14, 2, 60, 2, 61, -3, 0, 3168731136, 0, 4294956864, 2, 1, 2, 0, 2, 39, 3, 0, 4, 0, 4294966275, 3, 0, 4, 2, 15, 2, 62, 2, 0, 0, 6655, -1, 2, 16, 2, 63, -1, 2, 0, 0, 2047, 0, 4294885376, 3, 0, 2, 0, 3145727, 0, 2617294944, 0, 4294770688, 2, 22, 2, 55, 3, 0, 2, 0, 131135, 2, 97, 0, 70256639, 0, 71303167, 0, 272, 2, 40, 2, 6, 0, 65279, 2, 0, 2, 64, -1, 2, 98, 2, 65, 0, 4278255616, 0, 4294836227, 0, 4294549473, 0, 600178175, 0, 2952806400, 0, 268632067, 0, 4294543328, 0, 57540095, 0, 1577058304, 0, 1835008, 0, 4294688736, 2, 67, 2, 66, 0, 33554435, 2, 131, 2, 67, 0, 2952790016, 0, 131075, 0, 3594373096, 0, 67094296, 2, 66, -1, 0, 4294828e3, 0, 603979263, 0, 922746880, 0, 3, 0, 4294828001, 0, 602930687, 0, 1879048192, 0, 393219, 0, 4294828016, 0, 671088639, 0, 2154840064, 0, 4227858435, 0, 4236247008, 2, 68, 2, 36, -1, 2, 4, 0, 917503, 2, 36, -1, 2, 69, 0, 537788335, 0, 4026531935, -1, 0, 1, -1, 2, 32, 2, 70, 0, 7936, -3, 2, 0, 0, 2147485695, 0, 1010761728, 0, 4292984930, 0, 16387, 2, 0, 2, 14, 2, 20, 3, 0, 10, 2, 71, 2, 0, 2, 72, 2, 73, 2, 74, 2, 0, 2, 75, 2, 0, 2, 12, -1, 2, 22, 3, 0, 2, 2, 13, 2, 4, 3, 0, 18, 2, 76, 2, 5, 3, 0, 2, 2, 77, 0, 2147745791, 3, 17, 2, 0, 122879, 2, 0, 2, 9, 0, 276824064, -2, 3, 0, 2, 2, 40, 2, 0, 0, 4294903295, 2, 0, 2, 29, 2, 8, -1, 2, 16, 2, 48, 2, 0, 2, 78, 2, 64, -1, 2, 19, 2, 0, 2, 26, -2, 0, 128, -2, 2, 25, 2, 9, 0, 8160, -1, 2, 126, 0, 4227907585, 2, 0, 2, 35, 2, 0, 2, 79, 0, 4227915776, 2, 10, 2, 6, 2, 11, -1, 0, 74440192, 3, 0, 6, -2, 3, 0, 8, 2, 13, 2, 0, 2, 80, 2, 10, 2, 0, 2, 81, 2, 82, 2, 83, -3, 2, 84, 2, 85, -3, 2, 86, 2, 87, 2, 88, 2, 0, 2, 33, -83, 3, 0, 7, 0, 817183, 2, 0, 2, 14, 2, 0, 0, 33023, 2, 19, 3, 89, 2, -17, 2, 90, 0, 524157950, 2, 4, 2, 0, 2, 91, 2, 4, 2, 0, 2, 20, 2, 25, 2, 15, 3, 0, 2, 2, 57, 2, 0, -1, 2, 16, -16, 3, 0, 206, -2, 3, 0, 692, 2, 70, -1, 2, 16, 2, 10, 3, 0, 8, 2, 92, 0, 3072, 2, 0, 0, 2147516415, 2, 10, 3, 0, 2, 2, 22, 2, 93, 2, 94, 3, 0, 2, 2, 95, 2, 0, 2, 10, 2, 96, 0, 4294965179, 0, 7, 2, 0, 2, 9, 2, 94, 2, 9, -1, 0, 1761345536, 2, 97, 0, 4294901823, 2, 36, 2, 18, 2, 98, 2, 34, 2, 99, 0, 2080440287, 2, 0, 2, 33, 2, 157, 0, 3296722943, 2, 0, 0, 1046675455, 0, 939524101, 0, 1837055, 2, 100, 2, 101, 2, 20, 2, 102, 3, 0, 3, 0, 7, 3, 0, 349, 2, 47, 2, 103, 2, 7, -264, 3, 0, 11, 2, 21, 3, 0, 2, 2, 31, -1, 0, 2700607615, 2, 104, 2, 105, 3, 0, 2, 2, 17, 2, 106, 3, 0, 10, 2, 10, 2, 16, 2, 0, 2, 44, 2, 0, 2, 30, 2, 107, -3, 2, 108, 3, 0, 3, 2, 18, -1, 3, 5, 2, 2, 109, 2, 0, 2, 8, 2, 110, -1, 2, 111, 2, 112, 2, 113, -1, 3, 0, 3, 2, 12, -2, 2, 0, 2, 26, -8, 2, 18, 2, 0, 2, 27, -1, 2, 0, 2, 55, 2, 6, 2, 29, 2, 10, 2, 0, 2, 114, -1, 3, 0, 4, 2, 10, 2, 16, 2, 115, 2, 7, 2, 0, 2, 116, 2, 0, 2, 117, 2, 118, 2, 119, 2, 0, 2, 9, 3, 0, 9, 2, 19, 2, 29, 2, 30, 2, 120, 2, 46, -2, 2, 121, 2, 122, 2, 29, 2, 19, 2, 8, -2, 2, 123, 2, 29, 3, 31, 2, -1, 2, 0, 2, 37, -2, 0, 4277075969, 2, 29, -1, 3, 18, 2, -1, 2, 32, 2, 124, 2, 0, 3, 29, 2, 2, 34, 2, 17, -3, 3, 0, 2, 2, 33, -1, 2, 0, 2, 34, 2, 0, 2, 34, 2, 0, 2, 79, 2, 97, 0, 4294934591, 2, 35, -7, 2, 0, 2, 125, 0, 4261413116, 2, 57, 2, 18, 2, 41, 2, 35, 2, 16, 0, 3, 2, 16, 2, 124, 2, 19, 2, 126, 2, 127, -1, 0, 2490368, 2, 126, 2, 22, 2, 16, 2, 33, 2, 126, 2, 36, 0, 4294901904, 0, 4718591, 2, 126, 2, 34, 0, 335544350, -1, 2, 128, 0, 2147487743, 0, 1, -1, 2, 129, 2, 130, 2, 8, -1, 2, 131, 2, 67, 0, 3758161920, 0, 3, 2, 132, 0, 12582911, 0, 655360, -1, 2, 0, 2, 26, 0, 2147485568, 0, 3, 2, 0, 2, 22, 0, 176, -5, 2, 0, 2, 57, 0, 251658240, -1, 2, 0, 2, 22, 0, 16, -1, 2, 0, 0, 16779263, -2, 2, 12, -1, 2, 36, -5, 2, 0, 2, 133, -3, 3, 0, 2, 2, 51, 2, 134, 0, 2147549183, 0, 2, -2, 2, 135, 2, 27, 0, 10, 0, 4294965249, 0, 67633151, 0, 4026597376, 2, 0, 0, 536871935, 2, 16, 2, 0, 2, 40, 2, 136, -5, 2, 0, 0, 1, 2, 54, 2, 57, 0, 1, 2, 137, 2, 22, -3, 2, 138, 2, 27, 2, 139, 2, 140, 0, 16778239, 2, 16, 2, 7, 0, 131072, -7, 2, 34, 0, 4294836212, 2, 9, -3, 2, 66, -2, 3, 0, 28, 2, 31, -3, 3, 0, 3, 2, 141, 3, 0, 6, 2, 47, 3, 0, 9, 2, 36, -71, 2, 16, 3, 0, 2, 2, 27, 3, 0, 33, 2, 22, 0, 126, 3, 0, 124, 2, 12, 3, 0, 18, 2, 36, -213, 2, 10, -55, 3, 0, 17, 2, 40, 2, 8, 2, 16, 2, 0, 2, 8, 2, 16, 2, 56, 2, 0, 2, 22, 2, 79, 2, 142, 2, 22, -13, 2, 0, 2, 70, -6, 3, 0, 2, -1, 2, 143, 2, 9, -1, 3, 0, 2, 0, 67583, -1, 2, 106, -2, 0, 8126475, 3, 0, 230, 2, 12, 2, 51, 2, 0, 0, 1, -2, 3, 0, 3, 2, 34, 3, 0, 28, 2, 17, 2, 0, 2, 34, -240, 2, 144, 3, 0, 9, 2, 145, 2, 146, 2, 147, 3, 0, 11, 2, 7, -72, 3, 0, 3, 2, 148, 2, 149, -187, 3, 0, 2, 2, 52, 2, 0, 2, 150, 2, 151, 2, 59, 2, 0, 2, 152, 2, 153, 2, 154, 3, 0, 10, 2, 155, 2, 156, 2, 20, 3, 52, 2, 3, 53, 2, 3, 54, 2, 2, 157, -57, 3, 0, 4, 2, 158, -1, 2, 55, 2, 0, -1, 2, 16, 2, 0, 2, 56, -4, 2, 0, 0, 1065361407, 0, 16384, -9, 2, 16, 2, 56, 2, 0, 2, 133, -14, 2, 16, 2, 133, -6, 2, 16, 0, 81919, -6, 2, 8, 0, 3223273399, -7, 2, 159, 3, 0, 6, 2, 124, -1, 3, 0, 2, 0, 2063, -37, 2, 59, 2, 160, 2, 161, 2, 162, 2, 163, 2, 164, -138, 3, 0, 1335, -1, 3, 0, 136, 2, 8, 3, 0, 180, 2, 21, 3, 0, 233, 2, 165, 3, 0, 18, 2, 10, -77, 3, 0, 16, 2, 10, -47, 3, 0, 154, 2, 6, 3, 0, 264, 2, 31, -1244, 3, 0, 354, -26654], [4294967295, 4294967291, 4092460543, 4294828031, 4294967294, 134217726, 4294903807, 268435455, 2147483647, 1048575, 1073741823, 3892314111, 134217727, 1061158911, 4294910143, 4294901759, 4294901760, 262143, 536870911, 8388607, 4160749567, 4294918143, 65535, 67043328, 2281701374, 4294967264, 2097151, 131071, 4294902783, 4194303, 255, 67108863, 4294967039, 511, 524287, 63, 127, 3238002687, 4294549487, 4290772991, 33554431, 4294901888, 4286578687, 67043329, 4294770687, 67043583, 4294836223, 4294901775, 2047999, 67043343, 67051519, 2147483648, 4292870143, 4294934527, 4294966783, 4294959104, 16383, 32767, 67047423, 4294967279, 262083, 20511, 58720255, 493567, 1023, 603979775, 65536, 602799615, 805044223, 4294965206, 8191, 1031749119, 4294917631, 2134769663, 4286578493, 4282253311, 4294942719, 33540095, 4294905855, 15, 2868854591, 1608515583, 265232348, 534519807, 2147614720, 4294934528, 1060109444, 4093640016, 17376, 2139062143, 224, 4169138175, 4294909951, 4286578688, 4294967292, 4294965759, 4294836228, 4294966272, 4294967280, 32768, 8289918, 4294934399, 4294915071, 4294965375, 1602223615, 4294967259, 4294443008, 268369920, 4292804608, 4294967232, 486341884, 4294963199, 3087007615, 1073692671, 4128527, 4279238655, 4294902015, 4160684047, 4290246655, 469499899, 4294967231, 4294966591, 2445279231, 3670015, 31, 197631, 4294967288, 16777215, 4294705151, 3221208447, 4294902271, 4294549472, 4294921215, 4095, 4285526655, 4294966527, 1024, 4294705152, 4294966143, 64, 4294966719, 4292935679, 3774873592, 4194303999, 1877934080, 262655, 2555904, 4294902256, 536807423, 67043839, 3758096383, 3959414372, 3755993023, 2080374783, 4294835295, 4294967167, 4160749565, 4087, 8323075, 2147446655, 184024726, 2862017156, 1593309078, 268434431, 268434414, 4294901761]);
    isIDContinue = /* @__PURE__ */ __name((code) => (unicodeLookup[(code >>> 5) + 0] >>> code & 31 & 1) !== 0, "isIDContinue");
    isIDStart = /* @__PURE__ */ __name((code) => (unicodeLookup[(code >>> 5) + 34816] >>> code & 31 & 1) !== 0, "isIDStart");
    CharTypes = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      8 | 1024,
      0,
      0,
      8 | 2048,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      8192,
      0,
      1 | 2,
      0,
      0,
      8192,
      0,
      0,
      0,
      256,
      0,
      256 | 32768,
      0,
      0,
      2 | 16 | 128 | 32 | 64,
      2 | 16 | 128 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 32 | 64,
      2 | 16 | 512 | 64,
      2 | 16 | 512 | 64,
      0,
      0,
      16384,
      0,
      16384,
      0,
      0,
      1 | 2 | 64,
      1 | 2 | 64,
      1 | 2 | 64,
      1 | 2 | 64,
      1 | 2 | 64,
      1 | 2 | 64,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      1 | 2,
      0,
      1,
      0,
      0,
      1 | 2 | 4096,
      0,
      1 | 2 | 4 | 64,
      1 | 2 | 4 | 64,
      1 | 2 | 4 | 64,
      1 | 2 | 4 | 64,
      1 | 2 | 4 | 64,
      1 | 2 | 4 | 64,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      1 | 2 | 4,
      16384,
      0,
      16384,
      0,
      0
    ];
    isIdStart = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0
    ];
    isIdPart = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0
    ];
    __name(isIdentifierStart, "isIdentifierStart");
    __name(isIdentifierPart, "isIdentifierPart");
    __name(advanceChar, "advanceChar");
    __name(consumePossibleSurrogatePair, "consumePossibleSurrogatePair");
    __name(consumeLineFeed, "consumeLineFeed");
    __name(scanNewLine, "scanNewLine");
    __name(isExoticECMAScriptWhitespace, "isExoticECMAScriptWhitespace");
    __name(toHex, "toHex");
    __name(convertTokenType, "convertTokenType");
    CommentTypes = ["SingleLine", "MultiLine", "HTMLOpen", "HTMLClose", "HashbangComment"];
    __name(skipHashBang, "skipHashBang");
    __name(skipSingleHTMLComment, "skipSingleHTMLComment");
    __name(skipSingleLineComment, "skipSingleLineComment");
    __name(skipMultiLineComment, "skipMultiLineComment");
    errorMessages = {
      [0]: "Unexpected token",
      [30]: "Unexpected token: '%0'",
      [1]: "Octal escape sequences are not allowed in strict mode",
      [2]: "Octal escape sequences are not allowed in template strings",
      [3]: "\\8 and \\9 are not allowed in template strings",
      [4]: "Private identifier #%0 is not defined",
      [5]: "Illegal Unicode escape sequence",
      [6]: "Invalid code point %0",
      [7]: "Invalid hexadecimal escape sequence",
      [9]: "Octal literals are not allowed in strict mode",
      [8]: "Decimal integer literals with a leading zero are forbidden in strict mode",
      [10]: "Expected number in radix %0",
      [153]: "Invalid left-hand side assignment to a destructible right-hand side",
      [11]: "Non-number found after exponent indicator",
      [12]: "Invalid BigIntLiteral",
      [13]: "No identifiers allowed directly after numeric literal",
      [14]: "Escapes \\8 or \\9 are not syntactically valid escapes",
      [15]: "Escapes \\8 or \\9 are not allowed in strict mode",
      [16]: "Unterminated string literal",
      [17]: "Unterminated template literal",
      [18]: "Multiline comment was not closed properly",
      [19]: "The identifier contained dynamic unicode escape that was not closed",
      [20]: "Illegal character '%0'",
      [21]: "Missing hexadecimal digits",
      [22]: "Invalid implicit octal",
      [23]: "Invalid line break in string literal",
      [24]: "Only unicode escapes are legal in identifier names",
      [25]: "Expected '%0'",
      [26]: "Invalid left-hand side in assignment",
      [27]: "Invalid left-hand side in async arrow",
      [28]: 'Calls to super must be in the "constructor" method of a class expression or class declaration that has a superclass',
      [29]: "Member access on super must be in a method",
      [31]: "Await expression not allowed in formal parameter",
      [32]: "Yield expression not allowed in formal parameter",
      [95]: "Unexpected token: 'escaped keyword'",
      [33]: "Unary expressions as the left operand of an exponentiation expression must be disambiguated with parentheses",
      [125]: "Async functions can only be declared at the top level or inside a block",
      [34]: "Unterminated regular expression",
      [35]: "Unexpected regular expression flag",
      [36]: "Duplicate regular expression flag '%0'",
      [37]: "%0 functions must have exactly %1 argument%2",
      [38]: "Setter function argument must not be a rest parameter",
      [39]: "%0 declaration must have a name in this context",
      [40]: "Function name may not contain any reserved words or be eval or arguments in strict mode",
      [41]: "The rest operator is missing an argument",
      [42]: "A getter cannot be a generator",
      [43]: "A setter cannot be a generator",
      [44]: "A computed property name must be followed by a colon or paren",
      [136]: "Object literal keys that are strings or numbers must be a method or have a colon",
      [46]: "Found `* async x(){}` but this should be `async * x(){}`",
      [45]: "Getters and setters can not be generators",
      [47]: "'%0' can not be generator method",
      [48]: "No line break is allowed after '=>'",
      [49]: "The left-hand side of the arrow can only be destructed through assignment",
      [50]: "The binding declaration is not destructible",
      [51]: "Async arrow can not be followed by new expression",
      [52]: "Classes may not have a static property named 'prototype'",
      [53]: "Class constructor may not be a %0",
      [54]: "Duplicate constructor method in class",
      [55]: "Invalid increment/decrement operand",
      [56]: "Invalid use of `new` keyword on an increment/decrement expression",
      [57]: "`=>` is an invalid assignment target",
      [58]: "Rest element may not have a trailing comma",
      [59]: "Missing initializer in %0 declaration",
      [60]: "'for-%0' loop head declarations can not have an initializer",
      [61]: "Invalid left-hand side in for-%0 loop: Must have a single binding",
      [62]: "Invalid shorthand property initializer",
      [63]: "Property name __proto__ appears more than once in object literal",
      [64]: "Let is disallowed as a lexically bound name",
      [65]: "Invalid use of '%0' inside new expression",
      [66]: "Illegal 'use strict' directive in function with non-simple parameter list",
      [67]: 'Identifier "let" disallowed as left-hand side expression in strict mode',
      [68]: "Illegal continue statement",
      [69]: "Illegal break statement",
      [70]: "Cannot have `let[...]` as a var name in strict mode",
      [71]: "Invalid destructuring assignment target",
      [72]: "Rest parameter may not have a default initializer",
      [73]: "The rest argument must the be last parameter",
      [74]: "Invalid rest argument",
      [76]: "In strict mode code, functions can only be declared at top level or inside a block",
      [77]: "In non-strict mode code, functions can only be declared at top level, inside a block, or as the body of an if statement",
      [78]: "Without web compatibility enabled functions can not be declared at top level, inside a block, or as the body of an if statement",
      [79]: "Class declaration can't appear in single-statement context",
      [80]: "Invalid left-hand side in for-%0",
      [81]: "Invalid assignment in for-%0",
      [82]: "for await (... of ...) is only valid in async functions and async generators",
      [83]: "The first token after the template expression should be a continuation of the template",
      [85]: "`let` declaration not allowed here and `let` cannot be a regular var name in strict mode",
      [84]: "`let \n [` is a restricted production at the start of a statement",
      [86]: "Catch clause requires exactly one parameter, not more (and no trailing comma)",
      [87]: "Catch clause parameter does not support default values",
      [88]: "Missing catch or finally after try",
      [89]: "More than one default clause in switch statement",
      [90]: "Illegal newline after throw",
      [91]: "Strict mode code may not include a with statement",
      [92]: "Illegal return statement",
      [93]: "The left hand side of the for-header binding declaration is not destructible",
      [94]: "new.target only allowed within functions or static blocks",
      [96]: "'#' not followed by identifier",
      [102]: "Invalid keyword",
      [101]: "Can not use 'let' as a class name",
      [100]: "'A lexical declaration can't define a 'let' binding",
      [99]: "Can not use `let` as variable name in strict mode",
      [97]: "'%0' may not be used as an identifier in this context",
      [98]: "Await is only valid in async functions",
      [103]: "The %0 keyword can only be used with the module goal",
      [104]: "Unicode codepoint must not be greater than 0x10FFFF",
      [105]: "%0 source must be string",
      [106]: "Only a identifier or string can be used to indicate alias",
      [107]: "Only '*' or '{...}' can be imported after default",
      [108]: "'import defer' must be followed by a namespace import",
      [109]: "'import source' must be followed by a default import",
      [110]: "Trailing decorator may be followed by method",
      [111]: "Decorators can't be used with a constructor",
      [112]: "Can not use `await` as identifier in module or async func",
      [113]: "Can not use `await` as identifier in module",
      [114]: "HTML comments are only allowed with web compatibility (Annex B)",
      [115]: "The identifier 'let' must not be in expression position in strict mode",
      [116]: "Cannot assign to `eval` and `arguments` in strict mode",
      [117]: "The left-hand side of a for-of loop may not start with 'let'",
      [118]: "Block body arrows can not be immediately invoked without a group",
      [119]: "Block body arrows can not be immediately accessed without a group",
      [120]: "Unexpected strict mode reserved word",
      [121]: "Unexpected eval or arguments in strict mode",
      [122]: "Decorators must not be followed by a semicolon",
      [123]: "Calling delete on expression not allowed in strict mode",
      [124]: "Pattern can not have a tail",
      [126]: "Can not have a `yield` expression on the left side of a ternary",
      [127]: "An arrow function can not have a postfix update operator",
      [128]: "Invalid object literal key character after generator star",
      [129]: "Private fields can not be deleted",
      [131]: "Classes may not have a field called constructor",
      [130]: "Classes may not have a private element named constructor",
      [132]: "A class field initializer or static block may not contain arguments",
      [133]: "Generators can only be declared at the top level or inside a block",
      [134]: "Async methods are a restricted production and cannot have a newline following it",
      [135]: "Unexpected character after object literal property name",
      [137]: "Invalid key token",
      [138]: "Label '%0' has already been declared",
      [139]: "Label '%0' does not denote an iteration statement",
      [140]: "Undefined label '%0'",
      [141]: "Trailing comma is disallowed inside import(...) arguments",
      [142]: "Invalid binding in JSON import",
      [143]: "import() requires exactly one argument",
      [144]: "Cannot use new with import(...)",
      [145]: "... is not allowed in import()",
      [146]: "Expected '=>'",
      [147]: "Duplicate binding '%0'",
      [148]: "Duplicate private identifier #%0",
      [149]: "Cannot export a duplicate name '%0'",
      [152]: "Duplicate %0 for-binding",
      [150]: "Exported binding '%0' needs to refer to a top-level declared variable",
      [151]: "Unexpected private field",
      [155]: "Numeric separators are not allowed at the end of numeric literals",
      [154]: "Only one underscore is allowed as numeric separator",
      [156]: "JSX value should be either an expression or a quoted JSX text",
      [157]: "Expected corresponding JSX closing tag for %0",
      [158]: "Adjacent JSX elements must be wrapped in an enclosing tag",
      [159]: "JSX attributes must only be assigned a non-empty 'expression'",
      [160]: "'%0' has already been declared",
      [161]: "'%0' shadowed a catch clause binding",
      [162]: "Dot property must be an identifier",
      [163]: "Encountered invalid input after spread/rest argument",
      [164]: "Catch without try",
      [165]: "Finally without try",
      [166]: "Expected corresponding closing tag for JSX fragment",
      [167]: "Coalescing and logical operators used together in the same expression must be disambiguated with parentheses",
      [168]: "Invalid tagged template on optional chain",
      [169]: "Invalid optional chain from super property",
      [170]: "Invalid optional chain from new expression",
      [171]: 'Cannot use "import.meta" outside a module',
      [172]: "Leading decorators must be attached to a class declaration",
      [173]: "An export name cannot include a lone surrogate",
      [174]: "A string literal cannot be used as an exported binding without `from`",
      [175]: "Private fields can't be accessed on super",
      [176]: "The only valid meta property for import is 'import.meta'",
      [177]: "'import.meta' must not contain escaped characters",
      [178]: 'cannot use "await" as identifier inside an async function',
      [179]: 'cannot use "await" in static blocks',
      [180]: "Unexpected token `}`. Did you mean `&rbrace;` or `{'}'}`?",
      [181]: "Unexpected token `>`. Did you mean `&gt;` or `{'>'}`?",
      [182]: "Decorators can't be used with a static block"
    };
    ParseError = class extends SyntaxError {
      static {
        __name(this, "ParseError");
      }
      start;
      end;
      range;
      loc;
      description;
      constructor(start, end, type, ...params) {
        const description = errorMessages[type].replaceAll(/%(\d+)/g, (_, i) => params[i]);
        const message = "[" + start.line + ":" + start.column + "-" + end.line + ":" + end.column + "]: " + description;
        super(message);
        this.start = start.index;
        this.end = end.index;
        this.range = [start.index, end.index];
        this.loc = {
          start: { line: start.line, column: start.column },
          end: { line: end.line, column: end.column }
        };
        this.description = description;
      }
    };
    KeywordDescTable = [
      "end of source",
      "identifier",
      "number",
      "string",
      "regular expression",
      "false",
      "true",
      "null",
      "template continuation",
      "template tail",
      "=>",
      "(",
      "{",
      ".",
      "...",
      "}",
      ")",
      ";",
      ",",
      "[",
      "]",
      ":",
      "?",
      "'",
      '"',
      "++",
      "--",
      "=",
      "<<=",
      ">>=",
      ">>>=",
      "**=",
      "+=",
      "-=",
      "*=",
      "/=",
      "%=",
      "^=",
      "|=",
      "&=",
      "||=",
      "&&=",
      "??=",
      "typeof",
      "delete",
      "void",
      "!",
      "~",
      "+",
      "-",
      "in",
      "instanceof",
      "*",
      "%",
      "/",
      "**",
      "&&",
      "||",
      "===",
      "!==",
      "==",
      "!=",
      "<=",
      ">=",
      "<",
      ">",
      "<<",
      ">>",
      ">>>",
      "&",
      "|",
      "^",
      "var",
      "let",
      "const",
      "break",
      "case",
      "catch",
      "class",
      "continue",
      "debugger",
      "default",
      "do",
      "else",
      "export",
      "extends",
      "finally",
      "for",
      "function",
      "if",
      "import",
      "new",
      "return",
      "super",
      "switch",
      "this",
      "throw",
      "try",
      "while",
      "with",
      "implements",
      "interface",
      "package",
      "private",
      "protected",
      "public",
      "static",
      "yield",
      "as",
      "async",
      "await",
      "constructor",
      "get",
      "set",
      "accessor",
      "from",
      "of",
      "using",
      "enum",
      "eval",
      "arguments",
      "escaped keyword",
      "escaped future reserved keyword",
      "reserved if strict",
      "#",
      "BigIntLiteral",
      "??",
      "?.",
      "WhiteSpace",
      "Illegal",
      "LineTerminator",
      "PrivateField",
      "Template",
      "@",
      "target",
      "meta",
      "LineFeed",
      "Escaped",
      "JSXText"
    ];
    descKeywordTable = /* @__PURE__ */ new Map([
      ["this", 86111],
      ["function", 86104],
      ["if", 20569],
      ["return", 20572],
      ["var", 86088],
      ["else", 20563],
      ["for", 20567],
      ["new", 86107],
      ["in", 8673330],
      ["typeof", 16863275],
      ["while", 20578],
      ["case", 20556],
      ["break", 20555],
      ["try", 20577],
      ["catch", 20557],
      ["delete", 16863276],
      ["throw", 86112],
      ["switch", 86110],
      ["continue", 20559],
      ["default", 20561],
      ["instanceof", 8411187],
      ["do", 20562],
      ["void", 16863277],
      ["finally", 20566],
      ["async", 209005],
      ["await", 209006],
      ["class", 86094],
      ["const", 86090],
      ["constructor", 209007],
      ["debugger", 20560],
      ["export", 20564],
      ["extends", 20565],
      ["false", 86021],
      ["from", 209011],
      ["get", 209008],
      ["implements", 36964],
      ["import", 86106],
      ["interface", 36965],
      ["let", 241737],
      ["null", 86023],
      ["of", 471156],
      ["using", 209013],
      ["package", 36966],
      ["private", 36967],
      ["protected", 36968],
      ["public", 36969],
      ["set", 209009],
      ["static", 36970],
      ["super", 86109],
      ["true", 86022],
      ["with", 20579],
      ["yield", 241771],
      ["enum", 86134],
      ["eval", 537079927],
      ["as", 77932],
      ["arguments", 537079928],
      ["target", 209030],
      ["meta", 209031],
      ["accessor", 209010]
    ]);
    keywordLengths = [...descKeywordTable.keys()].map((keyword) => keyword.length);
    minKeywordLength = Math.min(...keywordLengths);
    maxKeywordLength = Math.max(...keywordLengths);
    __name(scanIdentifier, "scanIdentifier");
    __name(scanUnicodeIdentifier, "scanUnicodeIdentifier");
    __name(scanIdentifierSlowCase, "scanIdentifierSlowCase");
    __name(scanPrivateIdentifier, "scanPrivateIdentifier");
    __name(scanIdentifierUnicodeEscape, "scanIdentifierUnicodeEscape");
    __name(scanUnicodeEscape, "scanUnicodeEscape");
    __name(scanNumber, "scanNumber");
    __name(scanDecimalDigitsOrSeparator, "scanDecimalDigitsOrSeparator");
    (function(RegexState2) {
      RegexState2[RegexState2["Empty"] = 0] = "Empty";
      RegexState2[RegexState2["Escape"] = 1] = "Escape";
      RegexState2[RegexState2["Class"] = 2] = "Class";
    })(RegexState || (RegexState = {}));
    (function(RegexFlags2) {
      RegexFlags2[RegexFlags2["Empty"] = 0] = "Empty";
      RegexFlags2[RegexFlags2["IgnoreCase"] = 1] = "IgnoreCase";
      RegexFlags2[RegexFlags2["Global"] = 2] = "Global";
      RegexFlags2[RegexFlags2["Multiline"] = 4] = "Multiline";
      RegexFlags2[RegexFlags2["Unicode"] = 16] = "Unicode";
      RegexFlags2[RegexFlags2["Sticky"] = 8] = "Sticky";
      RegexFlags2[RegexFlags2["DotAll"] = 32] = "DotAll";
      RegexFlags2[RegexFlags2["Indices"] = 64] = "Indices";
      RegexFlags2[RegexFlags2["UnicodeSets"] = 128] = "UnicodeSets";
    })(RegexFlags || (RegexFlags = {}));
    __name(scanRegularExpression, "scanRegularExpression");
    __name(validate, "validate");
    __name(scanString, "scanString");
    __name(parseEscape, "parseEscape");
    __name(handleStringError, "handleStringError");
    __name(scanTemplate, "scanTemplate");
    __name(scanBadTemplate, "scanBadTemplate");
    __name(scanTemplateTail, "scanTemplateTail");
    TokenLookup = [
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      128,
      136,
      128,
      128,
      130,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      129,
      128,
      16842798,
      134283267,
      131,
      208897,
      8391477,
      8390213,
      134283267,
      67174411,
      16,
      8391476,
      25233968,
      18,
      25233969,
      67108877,
      8457014,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      134283266,
      21,
      1074790417,
      8456256,
      1077936155,
      8390721,
      22,
      133,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      208897,
      69271571,
      137,
      20,
      8389959,
      208897,
      132,
      4096,
      4096,
      4096,
      4096,
      4096,
      4096,
      4096,
      208897,
      4096,
      208897,
      208897,
      4096,
      208897,
      4096,
      208897,
      4096,
      208897,
      4096,
      4096,
      4096,
      208897,
      4096,
      4096,
      208897,
      4096,
      4096,
      2162700,
      8389702,
      1074790415,
      16842799,
      129
    ];
    __name(nextToken, "nextToken");
    __name(scanSingleToken, "scanSingleToken");
    __name(matchOrInsertSemicolon, "matchOrInsertSemicolon");
    __name(isValidStrictMode, "isValidStrictMode");
    __name(optionalBit, "optionalBit");
    __name(consumeOpt, "consumeOpt");
    __name(consume, "consume");
    __name(reinterpretToPattern, "reinterpretToPattern");
    __name(validateBindingIdentifier, "validateBindingIdentifier");
    __name(validateFunctionName, "validateFunctionName");
    __name(isStrictReservedWord, "isStrictReservedWord");
    __name(isPropertyWithPrivateFieldKey, "isPropertyWithPrivateFieldKey");
    __name(isValidLabel, "isValidLabel");
    __name(validateAndDeclareLabel, "validateAndDeclareLabel");
    __name(isEqualTagName, "isEqualTagName");
    __name(isValidIdentifier, "isValidIdentifier");
    __name(classifyIdentifier, "classifyIdentifier");
    entities = new Map(Object.entries({
      quot: '"',
      amp: "&",
      apos: "'",
      lt: "<",
      gt: ">",
      nbsp: "\xA0",
      iexcl: "\xA1",
      cent: "\xA2",
      pound: "\xA3",
      curren: "\xA4",
      yen: "\xA5",
      brvbar: "\xA6",
      sect: "\xA7",
      uml: "\xA8",
      copy: "\xA9",
      ordf: "\xAA",
      laquo: "\xAB",
      not: "\xAC",
      shy: "\xAD",
      reg: "\xAE",
      macr: "\xAF",
      deg: "\xB0",
      plusmn: "\xB1",
      sup2: "\xB2",
      sup3: "\xB3",
      acute: "\xB4",
      micro: "\xB5",
      para: "\xB6",
      middot: "\xB7",
      cedil: "\xB8",
      sup1: "\xB9",
      ordm: "\xBA",
      raquo: "\xBB",
      frac14: "\xBC",
      frac12: "\xBD",
      frac34: "\xBE",
      iquest: "\xBF",
      Agrave: "\xC0",
      Aacute: "\xC1",
      Acirc: "\xC2",
      Atilde: "\xC3",
      Auml: "\xC4",
      Aring: "\xC5",
      AElig: "\xC6",
      Ccedil: "\xC7",
      Egrave: "\xC8",
      Eacute: "\xC9",
      Ecirc: "\xCA",
      Euml: "\xCB",
      Igrave: "\xCC",
      Iacute: "\xCD",
      Icirc: "\xCE",
      Iuml: "\xCF",
      ETH: "\xD0",
      Ntilde: "\xD1",
      Ograve: "\xD2",
      Oacute: "\xD3",
      Ocirc: "\xD4",
      Otilde: "\xD5",
      Ouml: "\xD6",
      times: "\xD7",
      Oslash: "\xD8",
      Ugrave: "\xD9",
      Uacute: "\xDA",
      Ucirc: "\xDB",
      Uuml: "\xDC",
      Yacute: "\xDD",
      THORN: "\xDE",
      szlig: "\xDF",
      agrave: "\xE0",
      aacute: "\xE1",
      acirc: "\xE2",
      atilde: "\xE3",
      auml: "\xE4",
      aring: "\xE5",
      aelig: "\xE6",
      ccedil: "\xE7",
      egrave: "\xE8",
      eacute: "\xE9",
      ecirc: "\xEA",
      euml: "\xEB",
      igrave: "\xEC",
      iacute: "\xED",
      icirc: "\xEE",
      iuml: "\xEF",
      eth: "\xF0",
      ntilde: "\xF1",
      ograve: "\xF2",
      oacute: "\xF3",
      ocirc: "\xF4",
      otilde: "\xF5",
      ouml: "\xF6",
      divide: "\xF7",
      oslash: "\xF8",
      ugrave: "\xF9",
      uacute: "\xFA",
      ucirc: "\xFB",
      uuml: "\xFC",
      yacute: "\xFD",
      thorn: "\xFE",
      yuml: "\xFF",
      OElig: "\u0152",
      oelig: "\u0153",
      Scaron: "\u0160",
      scaron: "\u0161",
      Yuml: "\u0178",
      fnof: "\u0192",
      circ: "\u02C6",
      tilde: "\u02DC",
      Alpha: "\u0391",
      Beta: "\u0392",
      Gamma: "\u0393",
      Delta: "\u0394",
      Epsilon: "\u0395",
      Zeta: "\u0396",
      Eta: "\u0397",
      Theta: "\u0398",
      Iota: "\u0399",
      Kappa: "\u039A",
      Lambda: "\u039B",
      Mu: "\u039C",
      Nu: "\u039D",
      Xi: "\u039E",
      Omicron: "\u039F",
      Pi: "\u03A0",
      Rho: "\u03A1",
      Sigma: "\u03A3",
      Tau: "\u03A4",
      Upsilon: "\u03A5",
      Phi: "\u03A6",
      Chi: "\u03A7",
      Psi: "\u03A8",
      Omega: "\u03A9",
      alpha: "\u03B1",
      beta: "\u03B2",
      gamma: "\u03B3",
      delta: "\u03B4",
      epsilon: "\u03B5",
      zeta: "\u03B6",
      eta: "\u03B7",
      theta: "\u03B8",
      iota: "\u03B9",
      kappa: "\u03BA",
      lambda: "\u03BB",
      mu: "\u03BC",
      nu: "\u03BD",
      xi: "\u03BE",
      omicron: "\u03BF",
      pi: "\u03C0",
      rho: "\u03C1",
      sigmaf: "\u03C2",
      sigma: "\u03C3",
      tau: "\u03C4",
      upsilon: "\u03C5",
      phi: "\u03C6",
      chi: "\u03C7",
      psi: "\u03C8",
      omega: "\u03C9",
      thetasym: "\u03D1",
      upsih: "\u03D2",
      piv: "\u03D6",
      ensp: "\u2002",
      emsp: "\u2003",
      thinsp: "\u2009",
      zwnj: "\u200C",
      zwj: "\u200D",
      lrm: "\u200E",
      rlm: "\u200F",
      ndash: "\u2013",
      mdash: "\u2014",
      lsquo: "\u2018",
      rsquo: "\u2019",
      sbquo: "\u201A",
      ldquo: "\u201C",
      rdquo: "\u201D",
      bdquo: "\u201E",
      dagger: "\u2020",
      Dagger: "\u2021",
      bull: "\u2022",
      hellip: "\u2026",
      permil: "\u2030",
      prime: "\u2032",
      Prime: "\u2033",
      lsaquo: "\u2039",
      rsaquo: "\u203A",
      oline: "\u203E",
      frasl: "\u2044",
      euro: "\u20AC",
      image: "\u2111",
      weierp: "\u2118",
      real: "\u211C",
      trade: "\u2122",
      alefsym: "\u2135",
      larr: "\u2190",
      uarr: "\u2191",
      rarr: "\u2192",
      darr: "\u2193",
      harr: "\u2194",
      crarr: "\u21B5",
      lArr: "\u21D0",
      uArr: "\u21D1",
      rArr: "\u21D2",
      dArr: "\u21D3",
      hArr: "\u21D4",
      forall: "\u2200",
      part: "\u2202",
      exist: "\u2203",
      empty: "\u2205",
      nabla: "\u2207",
      isin: "\u2208",
      notin: "\u2209",
      ni: "\u220B",
      prod: "\u220F",
      sum: "\u2211",
      minus: "\u2212",
      lowast: "\u2217",
      radic: "\u221A",
      prop: "\u221D",
      infin: "\u221E",
      ang: "\u2220",
      and: "\u2227",
      or: "\u2228",
      cap: "\u2229",
      cup: "\u222A",
      int: "\u222B",
      there4: "\u2234",
      sim: "\u223C",
      cong: "\u2245",
      asymp: "\u2248",
      ne: "\u2260",
      equiv: "\u2261",
      le: "\u2264",
      ge: "\u2265",
      sub: "\u2282",
      sup: "\u2283",
      nsub: "\u2284",
      sube: "\u2286",
      supe: "\u2287",
      oplus: "\u2295",
      otimes: "\u2297",
      perp: "\u22A5",
      sdot: "\u22C5",
      lceil: "\u2308",
      rceil: "\u2309",
      lfloor: "\u230A",
      rfloor: "\u230B",
      lang: "\u2329",
      rang: "\u232A",
      loz: "\u25CA",
      spades: "\u2660",
      clubs: "\u2663",
      hearts: "\u2665",
      diams: "\u2666"
    }));
    __name(decodeHTMLStrict, "decodeHTMLStrict");
    __name(scanJSXAttributeValue, "scanJSXAttributeValue");
    __name(scanJSXString, "scanJSXString");
    __name(nextJSXToken, "nextJSXToken");
    __name(rescanJSXIdentifier, "rescanJSXIdentifier");
    nextFeatures = 1 | 2 | 4;
    __name(normalizeRanges, "normalizeRanges");
    __name(normalizeOptions, "normalizeOptions");
    PrivateScope = class {
      static {
        __name(this, "PrivateScope");
      }
      parser;
      parent;
      refs = /* @__PURE__ */ Object.create(null);
      privateIdentifiers = /* @__PURE__ */ new Map();
      constructor(parser, parent) {
        this.parser = parser;
        this.parent = parent;
      }
      addPrivateIdentifier(name, kind) {
        const { privateIdentifiers } = this;
        let focusKind = kind & (32 | 768);
        if (!(focusKind & 768))
          focusKind |= 768;
        const value = privateIdentifiers.get(name);
        if (this.hasPrivateIdentifier(name) && ((value & 32) !== (focusKind & 32) || value & focusKind & 768)) {
          this.parser.report(148, name);
        }
        privateIdentifiers.set(name, this.hasPrivateIdentifier(name) ? value | focusKind : focusKind);
      }
      addPrivateIdentifierRef(name) {
        this.refs[name] ??= [];
        this.refs[name].push(this.parser.tokenStart);
      }
      validatePrivateIdentifierRefs() {
        for (const name in this.refs) {
          if (this.hasPrivateIdentifier(name))
            continue;
          if (this.parent) {
            (this.parent.refs[name] ??= []).push(...this.refs[name]);
          } else {
            const { index, line, column } = this.refs[name][0];
            throw new ParseError({ index, line, column }, { index: index + name.length, line, column: column + name.length }, 4, name);
          }
        }
      }
      hasPrivateIdentifier(name) {
        return this.privateIdentifiers.has(name);
      }
    };
    Scope = class _Scope {
      static {
        __name(this, "Scope");
      }
      parser;
      type;
      parent;
      scopeError;
      variableBindings = /* @__PURE__ */ new Map();
      constructor(parser, type = 2, parent) {
        this.parser = parser;
        this.type = type;
        this.parent = parent;
      }
      createChildScope(type) {
        return new _Scope(this.parser, type, this);
      }
      addVarOrBlock(context, name, kind, tokenStart, tokenEnd, origin) {
        if (kind & 4) {
          this.addVarName(context, name, kind, tokenStart, tokenEnd);
        } else {
          this.addBlockName(context, name, kind, tokenStart, tokenEnd, origin);
        }
        if (origin & 64) {
          this.parser.declareUnboundVariable(name);
        }
      }
      addVarName(context, name, kind, tokenStart, tokenEnd) {
        const { parser } = this;
        let currentScope = this;
        while (currentScope && (currentScope.type & 128) === 0) {
          const { variableBindings } = currentScope;
          const value = variableBindings.get(name);
          if (value && value & 248) {
            if (parser.options.webcompat && (context & 1) === 0 && (kind & 128 && value & 68 || value & 128 && kind & 68)) ;
            else {
              throw new ParseError(tokenStart, tokenEnd, 147, name);
            }
          }
          if (currentScope === this) {
            if (value && value & 1 && kind & 1) {
              currentScope.recordScopeError(147, tokenStart, tokenEnd, name);
            }
          }
          if (value && (value & 256 || value & 512 && !parser.options.webcompat)) {
            throw new ParseError(tokenStart, tokenEnd, 147, name);
          }
          currentScope.variableBindings.set(name, kind);
          currentScope = currentScope.parent;
        }
      }
      hasVariable(name) {
        return this.variableBindings.has(name);
      }
      addBlockName(context, name, kind, tokenStart, tokenEnd, origin = 0) {
        const { parser } = this;
        const value = this.variableBindings.get(name);
        if (value && (value & 2) === 0) {
          if (kind & 1) {
            this.recordScopeError(147, tokenStart, tokenEnd, name);
          } else if (parser.options.webcompat && (context & 1) === 0 && origin & 2 && value === 64 && kind === 64) ;
          else {
            throw new ParseError(tokenStart, tokenEnd, 147, name);
          }
        }
        if (this.type & 64 && this.parent?.hasVariable(name) && (this.parent.variableBindings.get(name) & 2) === 0) {
          throw new ParseError(tokenStart, tokenEnd, 147, name);
        }
        if (this.type & 512 && value && (value & 2) === 0) {
          if (kind & 1) {
            this.recordScopeError(147, tokenStart, tokenEnd, name);
          }
        }
        if (this.type & 32) {
          if (this.parent.variableBindings.get(name) & 768)
            throw new ParseError(tokenStart, tokenEnd, 161, name);
        }
        this.variableBindings.set(name, kind);
      }
      recordScopeError(type, tokenStart, tokenEnd, ...params) {
        this.scopeError ??= {
          type,
          params,
          start: tokenStart,
          end: tokenEnd
        };
      }
      reportScopeError() {
        const { scopeError } = this;
        if (!scopeError) {
          return;
        }
        throw new ParseError(scopeError.start, scopeError.end, scopeError.type, ...scopeError.params);
      }
    };
    __name(createArrowHeadParsingScope, "createArrowHeadParsingScope");
    Parser = class {
      static {
        __name(this, "Parser");
      }
      source;
      lastOnToken = null;
      options;
      token = 1048576;
      flags = 0;
      features = 0;
      index = 0;
      line = 1;
      column = 0;
      startIndex = 0;
      end = 0;
      tokenIndex = 0;
      startColumn = 0;
      tokenColumn = 0;
      tokenLine = 1;
      startLine = 1;
      tokenValue = "";
      tokenRaw = "";
      templateEscapeError = void 0;
      tokenRegExp = void 0;
      currentChar = 0;
      exportedNames = /* @__PURE__ */ new Set();
      exportedBindings = /* @__PURE__ */ new Set();
      assignable = 0;
      destructible = 0;
      strictReservedRange = null;
      firstAwaitLocation = null;
      firstYieldLocation = null;
      leadingDecorators = { decorators: [] };
      constructor(source, rawOptions = {}) {
        this.source = source;
        this.end = source.length;
        this.currentChar = source.charCodeAt(0);
        this.options = normalizeOptions(rawOptions);
        this.features = this.options.features;
        if (Array.isArray(this.options.onComment)) {
          this.options.onComment = pushComment(this.options.onComment, this.options);
        }
        if (Array.isArray(this.options.onToken)) {
          this.options.onToken = pushToken(this.options.onToken, this.options);
        }
      }
      getToken() {
        return this.token;
      }
      setToken(value, replaceLast = false) {
        this.token = value;
        const { onToken } = this.options;
        if (onToken) {
          if (value !== 1048576) {
            const loc = {
              start: {
                line: this.tokenLine,
                column: this.tokenColumn
              },
              end: {
                line: this.line,
                column: this.column
              }
            };
            if (!replaceLast && this.lastOnToken) {
              onToken(...this.lastOnToken);
            }
            this.lastOnToken = [convertTokenType(value), this.tokenIndex, this.index, loc];
          } else {
            if (this.lastOnToken) {
              onToken(...this.lastOnToken);
              this.lastOnToken = null;
            }
          }
        }
        return value;
      }
      get tokenStart() {
        return {
          index: this.tokenIndex,
          line: this.tokenLine,
          column: this.tokenColumn
        };
      }
      get startPosition() {
        return {
          index: this.startIndex,
          line: this.startLine,
          column: this.startColumn
        };
      }
      get currentLocation() {
        return { index: this.index, line: this.line, column: this.column };
      }
      finishNode(node, start, end) {
        const { ranges } = this.options;
        if (ranges) {
          const endIndex = end ? end.index : this.startIndex;
          if (ranges.start)
            node.start = start.index;
          if (ranges.end)
            node.end = endIndex;
          if (ranges.range)
            node.range = [start.index, endIndex];
        }
        if (this.options.loc) {
          node.loc = {
            start: {
              line: start.line,
              column: start.column
            },
            end: end ? { line: end.line, column: end.column } : { line: this.startLine, column: this.startColumn }
          };
          if (this.options.source) {
            node.loc.source = this.options.source;
          }
        }
        return node;
      }
      addBindingToExports(name) {
        this.exportedBindings.add(name);
      }
      declareUnboundVariable(name) {
        const { exportedNames } = this;
        if (exportedNames.has(name)) {
          this.report(149, name);
        }
        exportedNames.add(name);
      }
      report(type, ...params) {
        throw new ParseError(this.tokenStart, this.currentLocation, type, ...params);
      }
      createScopeIfLexical(type, parent) {
        if (this.options.lexical) {
          return this.createScope(type, parent);
        }
        return void 0;
      }
      createScope(type, parent) {
        return new Scope(this, type, parent);
      }
      createPrivateScopeIfLexical(parent) {
        if (this.options.lexical) {
          return new PrivateScope(this, parent);
        }
        return void 0;
      }
      cloneIdentifier(original) {
        return structuredClone(original);
      }
      cloneStringLiteral(original) {
        return structuredClone(original);
      }
    };
    __name(pushComment, "pushComment");
    __name(pushToken, "pushToken");
    __name(parseSource, "parseSource");
    __name(parseStatementList, "parseStatementList");
    __name(parseModuleItemList, "parseModuleItemList");
    __name(parseModuleItem, "parseModuleItem");
    __name(parseStatementListItem, "parseStatementListItem");
    __name(parseStatement, "parseStatement");
    __name(parseExpressionOrLabelledStatement, "parseExpressionOrLabelledStatement");
    __name(finishExpressionOrLabelledStatement, "finishExpressionOrLabelledStatement");
    __name(parseBlock, "parseBlock");
    __name(parseReturnStatement, "parseReturnStatement");
    __name(parseExpressionStatement, "parseExpressionStatement");
    __name(parseLabelledStatement, "parseLabelledStatement");
    __name(parseAsyncArrowOrAsyncFunctionDeclaration, "parseAsyncArrowOrAsyncFunctionDeclaration");
    __name(parseDirective, "parseDirective");
    __name(parseEmptyStatement, "parseEmptyStatement");
    __name(parseThrowStatement, "parseThrowStatement");
    __name(parseIfStatement, "parseIfStatement");
    __name(parseConsequentOrAlternative, "parseConsequentOrAlternative");
    __name(parseSwitchStatement, "parseSwitchStatement");
    __name(parseWhileStatement, "parseWhileStatement");
    __name(parseIterationStatementBody, "parseIterationStatementBody");
    __name(parseContinueStatement, "parseContinueStatement");
    __name(parseBreakStatement, "parseBreakStatement");
    __name(parseWithStatement, "parseWithStatement");
    __name(parseDebuggerStatement, "parseDebuggerStatement");
    __name(parseTryStatement, "parseTryStatement");
    __name(parseCatchBlock, "parseCatchBlock");
    __name(parseStaticBlock, "parseStaticBlock");
    __name(parseDoWhileStatement, "parseDoWhileStatement");
    __name(parseLetIdentOrVarDeclarationStatement, "parseLetIdentOrVarDeclarationStatement");
    __name(nextTokenIsUsingOnSameLine, "nextTokenIsUsingOnSameLine");
    __name(isResourceBindingStart, "isResourceBindingStart");
    __name(parseUsingDeclarationOrExpressionStatement, "parseUsingDeclarationOrExpressionStatement");
    __name(parseAwaitUsingDeclarationOrExpressionStatement, "parseAwaitUsingDeclarationOrExpressionStatement");
    __name(parseLexicalDeclaration, "parseLexicalDeclaration");
    __name(parseVariableStatement, "parseVariableStatement");
    __name(parseVariableDeclarationList, "parseVariableDeclarationList");
    __name(parseVariableDeclaration, "parseVariableDeclaration");
    __name(parseForStatement, "parseForStatement");
    __name(parseRestrictedIdentifier, "parseRestrictedIdentifier");
    __name(parseImportDeclaration, "parseImportDeclaration");
    __name(parseImportNamespaceSpecifier, "parseImportNamespaceSpecifier");
    __name(parseModuleSpecifier, "parseModuleSpecifier");
    __name(parseImportSpecifierOrNamedImports, "parseImportSpecifierOrNamedImports");
    __name(parseImportMetaDeclaration, "parseImportMetaDeclaration");
    __name(parseImportCallDeclaration, "parseImportCallDeclaration");
    __name(parseExportDeclaration, "parseExportDeclaration");
    __name(parseExpression, "parseExpression");
    __name(parseSequenceExpression, "parseSequenceExpression");
    __name(parseExpressions, "parseExpressions");
    __name(parseAssignmentExpression, "parseAssignmentExpression");
    __name(parseAssignmentExpressionOrPattern, "parseAssignmentExpressionOrPattern");
    __name(parseConditionalExpression, "parseConditionalExpression");
    __name(parseBinaryExpression, "parseBinaryExpression");
    __name(parseUnaryExpression, "parseUnaryExpression");
    __name(parseAsyncExpression, "parseAsyncExpression");
    __name(parseYieldExpressionOrIdentifier, "parseYieldExpressionOrIdentifier");
    __name(parseAwaitExpressionOrIdentifier, "parseAwaitExpressionOrIdentifier");
    __name(parseFunctionBody, "parseFunctionBody");
    __name(parseSuperExpression, "parseSuperExpression");
    __name(parseLeftHandSideExpression, "parseLeftHandSideExpression");
    __name(parseUpdateExpression, "parseUpdateExpression");
    __name(parseMemberOrUpdateExpression, "parseMemberOrUpdateExpression");
    __name(parseOptionalChain, "parseOptionalChain");
    __name(parsePropertyOrPrivatePropertyName, "parsePropertyOrPrivatePropertyName");
    __name(parseUpdateExpressionPrefixed, "parseUpdateExpressionPrefixed");
    __name(parsePrimaryExpression, "parsePrimaryExpression");
    __name(parseImportCallOrMetaExpression, "parseImportCallOrMetaExpression");
    __name(parseImportMetaExpression, "parseImportMetaExpression");
    __name(parseImportExpression, "parseImportExpression");
    __name(parseImportAttributes, "parseImportAttributes");
    __name(parseStringLiteral, "parseStringLiteral");
    __name(parseIdentifierOrStringLiteral, "parseIdentifierOrStringLiteral");
    __name(parseModuleExportName, "parseModuleExportName");
    __name(parseBigIntLiteral, "parseBigIntLiteral");
    __name(parseTemplateLiteral, "parseTemplateLiteral");
    __name(parseTemplate, "parseTemplate");
    __name(reportTemplateEscapeError, "reportTemplateEscapeError");
    __name(parseTemplateElement, "parseTemplateElement");
    __name(parseSpreadElement, "parseSpreadElement");
    __name(parseArguments, "parseArguments");
    __name(parseIdentifier, "parseIdentifier");
    __name(parseLiteral, "parseLiteral");
    __name(parseNullOrTrueOrFalseLiteral, "parseNullOrTrueOrFalseLiteral");
    __name(parseThisExpression, "parseThisExpression");
    __name(parseFunctionDeclaration, "parseFunctionDeclaration");
    __name(parseFunctionExpression, "parseFunctionExpression");
    __name(parseArrayLiteral, "parseArrayLiteral");
    __name(parseArrayExpressionOrPattern, "parseArrayExpressionOrPattern");
    __name(parseArrayOrObjectAssignmentPattern, "parseArrayOrObjectAssignmentPattern");
    __name(parseSpreadOrRestElement, "parseSpreadOrRestElement");
    __name(parseMethodDefinition, "parseMethodDefinition");
    __name(parseObjectLiteral, "parseObjectLiteral");
    __name(parseObjectLiteralOrPattern, "parseObjectLiteralOrPattern");
    __name(parseMethodFormals, "parseMethodFormals");
    __name(parseComputedPropertyName, "parseComputedPropertyName");
    __name(parseParenthesizedExpression, "parseParenthesizedExpression");
    __name(parseIdentifierOrArrow, "parseIdentifierOrArrow");
    __name(parseArrowFromIdentifier, "parseArrowFromIdentifier");
    __name(parseParenthesizedArrow, "parseParenthesizedArrow");
    __name(parseArrowFunctionExpression, "parseArrowFunctionExpression");
    __name(parseFormalParametersOrFormalList, "parseFormalParametersOrFormalList");
    __name(parseMemberExpressionNoCall, "parseMemberExpressionNoCall");
    __name(parseNewExpression, "parseNewExpression");
    __name(parseMetaProperty, "parseMetaProperty");
    __name(parseAsyncArrowAfterIdent, "parseAsyncArrowAfterIdent");
    __name(parseAsyncArrowOrCallExpression, "parseAsyncArrowOrCallExpression");
    __name(parseRegExpLiteral, "parseRegExpLiteral");
    __name(parseClassDeclaration, "parseClassDeclaration");
    __name(parseClassExpression, "parseClassExpression");
    __name(parseDecorators, "parseDecorators");
    __name(parseDecorator, "parseDecorator");
    __name(parseClassBody, "parseClassBody");
    __name(parseClassElementList, "parseClassElementList");
    __name(parsePrivateIdentifier, "parsePrivateIdentifier");
    __name(parsePropertyDefinition, "parsePropertyDefinition");
    __name(parseBindingPattern, "parseBindingPattern");
    __name(parseAndClassifyIdentifier, "parseAndClassifyIdentifier");
    __name(parseJSXRootElementOrFragment, "parseJSXRootElementOrFragment");
    __name(parseJSXOpeningFragment, "parseJSXOpeningFragment");
    __name(parseJSXClosingElement, "parseJSXClosingElement");
    __name(parseJSXClosingFragment, "parseJSXClosingFragment");
    __name(parseJSXChildrenAndClosingElement, "parseJSXChildrenAndClosingElement");
    __name(parseJSXChildrenAndClosingFragment, "parseJSXChildrenAndClosingFragment");
    __name(parseJSXChildOrClosingElement, "parseJSXChildOrClosingElement");
    __name(parseJSXChildOrClosingFragment, "parseJSXChildOrClosingFragment");
    __name(parseJSXText, "parseJSXText");
    __name(parseJSXOpeningElementOrSelfCloseElement, "parseJSXOpeningElementOrSelfCloseElement");
    __name(parseJSXElementName, "parseJSXElementName");
    __name(parseJSXMemberExpression, "parseJSXMemberExpression");
    __name(parseJSXAttributes, "parseJSXAttributes");
    __name(parseJSXSpreadAttribute, "parseJSXSpreadAttribute");
    __name(parseJsxAttribute, "parseJsxAttribute");
    __name(parseJSXNamespacedName, "parseJSXNamespacedName");
    __name(parseJSXExpressionContainer, "parseJSXExpressionContainer");
    __name(parseJSXSpreadChild, "parseJSXSpreadChild");
    __name(parseJSXEmptyExpression, "parseJSXEmptyExpression");
    __name(parseJSXIdentifier, "parseJSXIdentifier");
    ({ version: version2 } = packageJson);
    __name(parseScript, "parseScript");
    __name(parseModule, "parseModule");
  }
});

// node_modules/lru-cache/index.mjs
var perf, hasAbortController, AC, hasAbortSignal, hasACAbortSignal, AS, warned, deprecatedOption, deprecatedMethod, deprecatedProperty, emitWarning2, shouldWarn, warn, isPosInt, getUintArray, ZeroArray, Stack, LRUCache, lru_cache_default;
var init_lru_cache = __esm({
  "node_modules/lru-cache/index.mjs"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    perf = typeof performance === "object" && performance && typeof performance.now === "function" ? performance : Date;
    hasAbortController = typeof AbortController === "function";
    AC = hasAbortController ? AbortController : class AbortController2 {
      static {
        __name(this, "AbortController");
      }
      constructor() {
        this.signal = new AS();
      }
      abort(reason = new Error("This operation was aborted")) {
        this.signal.reason = this.signal.reason || reason;
        this.signal.aborted = true;
        this.signal.dispatchEvent({
          type: "abort",
          target: this.signal
        });
      }
    };
    hasAbortSignal = typeof AbortSignal === "function";
    hasACAbortSignal = typeof AC.AbortSignal === "function";
    AS = hasAbortSignal ? AbortSignal : hasACAbortSignal ? AC.AbortController : class AbortSignal2 {
      static {
        __name(this, "AbortSignal");
      }
      constructor() {
        this.reason = void 0;
        this.aborted = false;
        this._listeners = [];
      }
      dispatchEvent(e) {
        if (e.type === "abort") {
          this.aborted = true;
          this.onabort(e);
          this._listeners.forEach((f) => f(e), this);
        }
      }
      onabort() {
      }
      addEventListener(ev, fn) {
        if (ev === "abort") {
          this._listeners.push(fn);
        }
      }
      removeEventListener(ev, fn) {
        if (ev === "abort") {
          this._listeners = this._listeners.filter((f) => f !== fn);
        }
      }
    };
    warned = /* @__PURE__ */ new Set();
    deprecatedOption = /* @__PURE__ */ __name((opt, instead) => {
      const code = `LRU_CACHE_OPTION_${opt}`;
      if (shouldWarn(code)) {
        warn(code, `${opt} option`, `options.${instead}`, LRUCache);
      }
    }, "deprecatedOption");
    deprecatedMethod = /* @__PURE__ */ __name((method, instead) => {
      const code = `LRU_CACHE_METHOD_${method}`;
      if (shouldWarn(code)) {
        const { prototype } = LRUCache;
        const { get } = Object.getOwnPropertyDescriptor(prototype, method);
        warn(code, `${method} method`, `cache.${instead}()`, get);
      }
    }, "deprecatedMethod");
    deprecatedProperty = /* @__PURE__ */ __name((field, instead) => {
      const code = `LRU_CACHE_PROPERTY_${field}`;
      if (shouldWarn(code)) {
        const { prototype } = LRUCache;
        const { get } = Object.getOwnPropertyDescriptor(prototype, field);
        warn(code, `${field} property`, `cache.${instead}`, get);
      }
    }, "deprecatedProperty");
    emitWarning2 = /* @__PURE__ */ __name((...a) => {
      typeof process === "object" && process && typeof process.emitWarning === "function" ? process.emitWarning(...a) : console.error(...a);
    }, "emitWarning");
    shouldWarn = /* @__PURE__ */ __name((code) => !warned.has(code), "shouldWarn");
    warn = /* @__PURE__ */ __name((code, what, instead, fn) => {
      warned.add(code);
      const msg = `The ${what} is deprecated. Please use ${instead} instead.`;
      emitWarning2(msg, "DeprecationWarning", code, fn);
    }, "warn");
    isPosInt = /* @__PURE__ */ __name((n) => n && n === Math.floor(n) && n > 0 && isFinite(n), "isPosInt");
    getUintArray = /* @__PURE__ */ __name((max) => !isPosInt(max) ? null : max <= Math.pow(2, 8) ? Uint8Array : max <= Math.pow(2, 16) ? Uint16Array : max <= Math.pow(2, 32) ? Uint32Array : max <= Number.MAX_SAFE_INTEGER ? ZeroArray : null, "getUintArray");
    ZeroArray = class extends Array {
      static {
        __name(this, "ZeroArray");
      }
      constructor(size) {
        super(size);
        this.fill(0);
      }
    };
    Stack = class {
      static {
        __name(this, "Stack");
      }
      constructor(max) {
        if (max === 0) {
          return [];
        }
        const UintArray = getUintArray(max);
        this.heap = new UintArray(max);
        this.length = 0;
      }
      push(n) {
        this.heap[this.length++] = n;
      }
      pop() {
        return this.heap[--this.length];
      }
    };
    LRUCache = class _LRUCache {
      static {
        __name(this, "LRUCache");
      }
      constructor(options = {}) {
        const {
          max = 0,
          ttl,
          ttlResolution = 1,
          ttlAutopurge,
          updateAgeOnGet,
          updateAgeOnHas,
          allowStale,
          dispose,
          disposeAfter,
          noDisposeOnSet,
          noUpdateTTL,
          maxSize = 0,
          maxEntrySize = 0,
          sizeCalculation,
          fetchMethod,
          fetchContext,
          noDeleteOnFetchRejection,
          noDeleteOnStaleGet,
          allowStaleOnFetchRejection,
          allowStaleOnFetchAbort,
          ignoreFetchAbort
        } = options;
        const { length, maxAge, stale } = options instanceof _LRUCache ? {} : options;
        if (max !== 0 && !isPosInt(max)) {
          throw new TypeError("max option must be a nonnegative integer");
        }
        const UintArray = max ? getUintArray(max) : Array;
        if (!UintArray) {
          throw new Error("invalid max value: " + max);
        }
        this.max = max;
        this.maxSize = maxSize;
        this.maxEntrySize = maxEntrySize || this.maxSize;
        this.sizeCalculation = sizeCalculation || length;
        if (this.sizeCalculation) {
          if (!this.maxSize && !this.maxEntrySize) {
            throw new TypeError(
              "cannot set sizeCalculation without setting maxSize or maxEntrySize"
            );
          }
          if (typeof this.sizeCalculation !== "function") {
            throw new TypeError("sizeCalculation set to non-function");
          }
        }
        this.fetchMethod = fetchMethod || null;
        if (this.fetchMethod && typeof this.fetchMethod !== "function") {
          throw new TypeError(
            "fetchMethod must be a function if specified"
          );
        }
        this.fetchContext = fetchContext;
        if (!this.fetchMethod && fetchContext !== void 0) {
          throw new TypeError(
            "cannot set fetchContext without fetchMethod"
          );
        }
        this.keyMap = /* @__PURE__ */ new Map();
        this.keyList = new Array(max).fill(null);
        this.valList = new Array(max).fill(null);
        this.next = new UintArray(max);
        this.prev = new UintArray(max);
        this.head = 0;
        this.tail = 0;
        this.free = new Stack(max);
        this.initialFill = 1;
        this.size = 0;
        if (typeof dispose === "function") {
          this.dispose = dispose;
        }
        if (typeof disposeAfter === "function") {
          this.disposeAfter = disposeAfter;
          this.disposed = [];
        } else {
          this.disposeAfter = null;
          this.disposed = null;
        }
        this.noDisposeOnSet = !!noDisposeOnSet;
        this.noUpdateTTL = !!noUpdateTTL;
        this.noDeleteOnFetchRejection = !!noDeleteOnFetchRejection;
        this.allowStaleOnFetchRejection = !!allowStaleOnFetchRejection;
        this.allowStaleOnFetchAbort = !!allowStaleOnFetchAbort;
        this.ignoreFetchAbort = !!ignoreFetchAbort;
        if (this.maxEntrySize !== 0) {
          if (this.maxSize !== 0) {
            if (!isPosInt(this.maxSize)) {
              throw new TypeError(
                "maxSize must be a positive integer if specified"
              );
            }
          }
          if (!isPosInt(this.maxEntrySize)) {
            throw new TypeError(
              "maxEntrySize must be a positive integer if specified"
            );
          }
          this.initializeSizeTracking();
        }
        this.allowStale = !!allowStale || !!stale;
        this.noDeleteOnStaleGet = !!noDeleteOnStaleGet;
        this.updateAgeOnGet = !!updateAgeOnGet;
        this.updateAgeOnHas = !!updateAgeOnHas;
        this.ttlResolution = isPosInt(ttlResolution) || ttlResolution === 0 ? ttlResolution : 1;
        this.ttlAutopurge = !!ttlAutopurge;
        this.ttl = ttl || maxAge || 0;
        if (this.ttl) {
          if (!isPosInt(this.ttl)) {
            throw new TypeError(
              "ttl must be a positive integer if specified"
            );
          }
          this.initializeTTLTracking();
        }
        if (this.max === 0 && this.ttl === 0 && this.maxSize === 0) {
          throw new TypeError(
            "At least one of max, maxSize, or ttl is required"
          );
        }
        if (!this.ttlAutopurge && !this.max && !this.maxSize) {
          const code = "LRU_CACHE_UNBOUNDED";
          if (shouldWarn(code)) {
            warned.add(code);
            const msg = "TTL caching without ttlAutopurge, max, or maxSize can result in unbounded memory consumption.";
            emitWarning2(msg, "UnboundedCacheWarning", code, _LRUCache);
          }
        }
        if (stale) {
          deprecatedOption("stale", "allowStale");
        }
        if (maxAge) {
          deprecatedOption("maxAge", "ttl");
        }
        if (length) {
          deprecatedOption("length", "sizeCalculation");
        }
      }
      getRemainingTTL(key) {
        return this.has(key, { updateAgeOnHas: false }) ? Infinity : 0;
      }
      initializeTTLTracking() {
        this.ttls = new ZeroArray(this.max);
        this.starts = new ZeroArray(this.max);
        this.setItemTTL = (index, ttl, start = perf.now()) => {
          this.starts[index] = ttl !== 0 ? start : 0;
          this.ttls[index] = ttl;
          if (ttl !== 0 && this.ttlAutopurge) {
            const t = setTimeout(() => {
              if (this.isStale(index)) {
                this.delete(this.keyList[index]);
              }
            }, ttl + 1);
            if (t.unref) {
              t.unref();
            }
          }
        };
        this.updateItemAge = (index) => {
          this.starts[index] = this.ttls[index] !== 0 ? perf.now() : 0;
        };
        this.statusTTL = (status, index) => {
          if (status) {
            status.ttl = this.ttls[index];
            status.start = this.starts[index];
            status.now = cachedNow || getNow();
            status.remainingTTL = status.now + status.ttl - status.start;
          }
        };
        let cachedNow = 0;
        const getNow = /* @__PURE__ */ __name(() => {
          const n = perf.now();
          if (this.ttlResolution > 0) {
            cachedNow = n;
            const t = setTimeout(
              () => cachedNow = 0,
              this.ttlResolution
            );
            if (t.unref) {
              t.unref();
            }
          }
          return n;
        }, "getNow");
        this.getRemainingTTL = (key) => {
          const index = this.keyMap.get(key);
          if (index === void 0) {
            return 0;
          }
          return this.ttls[index] === 0 || this.starts[index] === 0 ? Infinity : this.starts[index] + this.ttls[index] - (cachedNow || getNow());
        };
        this.isStale = (index) => {
          return this.ttls[index] !== 0 && this.starts[index] !== 0 && (cachedNow || getNow()) - this.starts[index] > this.ttls[index];
        };
      }
      updateItemAge(_index) {
      }
      statusTTL(_status, _index) {
      }
      setItemTTL(_index, _ttl, _start) {
      }
      isStale(_index) {
        return false;
      }
      initializeSizeTracking() {
        this.calculatedSize = 0;
        this.sizes = new ZeroArray(this.max);
        this.removeItemSize = (index) => {
          this.calculatedSize -= this.sizes[index];
          this.sizes[index] = 0;
        };
        this.requireSize = (k, v, size, sizeCalculation) => {
          if (this.isBackgroundFetch(v)) {
            return 0;
          }
          if (!isPosInt(size)) {
            if (sizeCalculation) {
              if (typeof sizeCalculation !== "function") {
                throw new TypeError("sizeCalculation must be a function");
              }
              size = sizeCalculation(v, k);
              if (!isPosInt(size)) {
                throw new TypeError(
                  "sizeCalculation return invalid (expect positive integer)"
                );
              }
            } else {
              throw new TypeError(
                "invalid size value (must be positive integer). When maxSize or maxEntrySize is used, sizeCalculation or size must be set."
              );
            }
          }
          return size;
        };
        this.addItemSize = (index, size, status) => {
          this.sizes[index] = size;
          if (this.maxSize) {
            const maxSize = this.maxSize - this.sizes[index];
            while (this.calculatedSize > maxSize) {
              this.evict(true);
            }
          }
          this.calculatedSize += this.sizes[index];
          if (status) {
            status.entrySize = size;
            status.totalCalculatedSize = this.calculatedSize;
          }
        };
      }
      removeItemSize(_index) {
      }
      addItemSize(_index, _size) {
      }
      requireSize(_k, _v, size, sizeCalculation) {
        if (size || sizeCalculation) {
          throw new TypeError(
            "cannot set size without setting maxSize or maxEntrySize on cache"
          );
        }
      }
      *indexes({ allowStale = this.allowStale } = {}) {
        if (this.size) {
          for (let i = this.tail; true; ) {
            if (!this.isValidIndex(i)) {
              break;
            }
            if (allowStale || !this.isStale(i)) {
              yield i;
            }
            if (i === this.head) {
              break;
            } else {
              i = this.prev[i];
            }
          }
        }
      }
      *rindexes({ allowStale = this.allowStale } = {}) {
        if (this.size) {
          for (let i = this.head; true; ) {
            if (!this.isValidIndex(i)) {
              break;
            }
            if (allowStale || !this.isStale(i)) {
              yield i;
            }
            if (i === this.tail) {
              break;
            } else {
              i = this.next[i];
            }
          }
        }
      }
      isValidIndex(index) {
        return index !== void 0 && this.keyMap.get(this.keyList[index]) === index;
      }
      *entries() {
        for (const i of this.indexes()) {
          if (this.valList[i] !== void 0 && this.keyList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield [this.keyList[i], this.valList[i]];
          }
        }
      }
      *rentries() {
        for (const i of this.rindexes()) {
          if (this.valList[i] !== void 0 && this.keyList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield [this.keyList[i], this.valList[i]];
          }
        }
      }
      *keys() {
        for (const i of this.indexes()) {
          if (this.keyList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield this.keyList[i];
          }
        }
      }
      *rkeys() {
        for (const i of this.rindexes()) {
          if (this.keyList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield this.keyList[i];
          }
        }
      }
      *values() {
        for (const i of this.indexes()) {
          if (this.valList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield this.valList[i];
          }
        }
      }
      *rvalues() {
        for (const i of this.rindexes()) {
          if (this.valList[i] !== void 0 && !this.isBackgroundFetch(this.valList[i])) {
            yield this.valList[i];
          }
        }
      }
      [Symbol.iterator]() {
        return this.entries();
      }
      find(fn, getOptions) {
        for (const i of this.indexes()) {
          const v = this.valList[i];
          const value = this.isBackgroundFetch(v) ? v.__staleWhileFetching : v;
          if (value === void 0) continue;
          if (fn(value, this.keyList[i], this)) {
            return this.get(this.keyList[i], getOptions);
          }
        }
      }
      forEach(fn, thisp = this) {
        for (const i of this.indexes()) {
          const v = this.valList[i];
          const value = this.isBackgroundFetch(v) ? v.__staleWhileFetching : v;
          if (value === void 0) continue;
          fn.call(thisp, value, this.keyList[i], this);
        }
      }
      rforEach(fn, thisp = this) {
        for (const i of this.rindexes()) {
          const v = this.valList[i];
          const value = this.isBackgroundFetch(v) ? v.__staleWhileFetching : v;
          if (value === void 0) continue;
          fn.call(thisp, value, this.keyList[i], this);
        }
      }
      get prune() {
        deprecatedMethod("prune", "purgeStale");
        return this.purgeStale;
      }
      purgeStale() {
        let deleted = false;
        for (const i of this.rindexes({ allowStale: true })) {
          if (this.isStale(i)) {
            this.delete(this.keyList[i]);
            deleted = true;
          }
        }
        return deleted;
      }
      dump() {
        const arr = [];
        for (const i of this.indexes({ allowStale: true })) {
          const key = this.keyList[i];
          const v = this.valList[i];
          const value = this.isBackgroundFetch(v) ? v.__staleWhileFetching : v;
          if (value === void 0) continue;
          const entry = { value };
          if (this.ttls) {
            entry.ttl = this.ttls[i];
            const age = perf.now() - this.starts[i];
            entry.start = Math.floor(Date.now() - age);
          }
          if (this.sizes) {
            entry.size = this.sizes[i];
          }
          arr.unshift([key, entry]);
        }
        return arr;
      }
      load(arr) {
        this.clear();
        for (const [key, entry] of arr) {
          if (entry.start) {
            const age = Date.now() - entry.start;
            entry.start = perf.now() - age;
          }
          this.set(key, entry.value, entry);
        }
      }
      dispose(_v, _k, _reason) {
      }
      set(k, v, {
        ttl = this.ttl,
        start,
        noDisposeOnSet = this.noDisposeOnSet,
        size = 0,
        sizeCalculation = this.sizeCalculation,
        noUpdateTTL = this.noUpdateTTL,
        status
      } = {}) {
        size = this.requireSize(k, v, size, sizeCalculation);
        if (this.maxEntrySize && size > this.maxEntrySize) {
          if (status) {
            status.set = "miss";
            status.maxEntrySizeExceeded = true;
          }
          this.delete(k);
          return this;
        }
        let index = this.size === 0 ? void 0 : this.keyMap.get(k);
        if (index === void 0) {
          index = this.newIndex();
          this.keyList[index] = k;
          this.valList[index] = v;
          this.keyMap.set(k, index);
          this.next[this.tail] = index;
          this.prev[index] = this.tail;
          this.tail = index;
          this.size++;
          this.addItemSize(index, size, status);
          if (status) {
            status.set = "add";
          }
          noUpdateTTL = false;
        } else {
          this.moveToTail(index);
          const oldVal = this.valList[index];
          if (v !== oldVal) {
            if (this.isBackgroundFetch(oldVal)) {
              oldVal.__abortController.abort(new Error("replaced"));
            } else {
              if (!noDisposeOnSet) {
                this.dispose(oldVal, k, "set");
                if (this.disposeAfter) {
                  this.disposed.push([oldVal, k, "set"]);
                }
              }
            }
            this.removeItemSize(index);
            this.valList[index] = v;
            this.addItemSize(index, size, status);
            if (status) {
              status.set = "replace";
              const oldValue = oldVal && this.isBackgroundFetch(oldVal) ? oldVal.__staleWhileFetching : oldVal;
              if (oldValue !== void 0) status.oldValue = oldValue;
            }
          } else if (status) {
            status.set = "update";
          }
        }
        if (ttl !== 0 && this.ttl === 0 && !this.ttls) {
          this.initializeTTLTracking();
        }
        if (!noUpdateTTL) {
          this.setItemTTL(index, ttl, start);
        }
        this.statusTTL(status, index);
        if (this.disposeAfter) {
          while (this.disposed.length) {
            this.disposeAfter(...this.disposed.shift());
          }
        }
        return this;
      }
      newIndex() {
        if (this.size === 0) {
          return this.tail;
        }
        if (this.size === this.max && this.max !== 0) {
          return this.evict(false);
        }
        if (this.free.length !== 0) {
          return this.free.pop();
        }
        return this.initialFill++;
      }
      pop() {
        if (this.size) {
          const val = this.valList[this.head];
          this.evict(true);
          return val;
        }
      }
      evict(free) {
        const head = this.head;
        const k = this.keyList[head];
        const v = this.valList[head];
        if (this.isBackgroundFetch(v)) {
          v.__abortController.abort(new Error("evicted"));
        } else {
          this.dispose(v, k, "evict");
          if (this.disposeAfter) {
            this.disposed.push([v, k, "evict"]);
          }
        }
        this.removeItemSize(head);
        if (free) {
          this.keyList[head] = null;
          this.valList[head] = null;
          this.free.push(head);
        }
        this.head = this.next[head];
        this.keyMap.delete(k);
        this.size--;
        return head;
      }
      has(k, { updateAgeOnHas = this.updateAgeOnHas, status } = {}) {
        const index = this.keyMap.get(k);
        if (index !== void 0) {
          if (!this.isStale(index)) {
            if (updateAgeOnHas) {
              this.updateItemAge(index);
            }
            if (status) status.has = "hit";
            this.statusTTL(status, index);
            return true;
          } else if (status) {
            status.has = "stale";
            this.statusTTL(status, index);
          }
        } else if (status) {
          status.has = "miss";
        }
        return false;
      }
      // like get(), but without any LRU updating or TTL expiration
      peek(k, { allowStale = this.allowStale } = {}) {
        const index = this.keyMap.get(k);
        if (index !== void 0 && (allowStale || !this.isStale(index))) {
          const v = this.valList[index];
          return this.isBackgroundFetch(v) ? v.__staleWhileFetching : v;
        }
      }
      backgroundFetch(k, index, options, context) {
        const v = index === void 0 ? void 0 : this.valList[index];
        if (this.isBackgroundFetch(v)) {
          return v;
        }
        const ac = new AC();
        if (options.signal) {
          options.signal.addEventListener(
            "abort",
            () => ac.abort(options.signal.reason)
          );
        }
        const fetchOpts = {
          signal: ac.signal,
          options,
          context
        };
        const cb = /* @__PURE__ */ __name((v2, updateCache = false) => {
          const { aborted } = ac.signal;
          const ignoreAbort = options.ignoreFetchAbort && v2 !== void 0;
          if (options.status) {
            if (aborted && !updateCache) {
              options.status.fetchAborted = true;
              options.status.fetchError = ac.signal.reason;
              if (ignoreAbort) options.status.fetchAbortIgnored = true;
            } else {
              options.status.fetchResolved = true;
            }
          }
          if (aborted && !ignoreAbort && !updateCache) {
            return fetchFail(ac.signal.reason);
          }
          if (this.valList[index] === p) {
            if (v2 === void 0) {
              if (p.__staleWhileFetching) {
                this.valList[index] = p.__staleWhileFetching;
              } else {
                this.delete(k);
              }
            } else {
              if (options.status) options.status.fetchUpdated = true;
              this.set(k, v2, fetchOpts.options);
            }
          }
          return v2;
        }, "cb");
        const eb = /* @__PURE__ */ __name((er) => {
          if (options.status) {
            options.status.fetchRejected = true;
            options.status.fetchError = er;
          }
          return fetchFail(er);
        }, "eb");
        const fetchFail = /* @__PURE__ */ __name((er) => {
          const { aborted } = ac.signal;
          const allowStaleAborted = aborted && options.allowStaleOnFetchAbort;
          const allowStale = allowStaleAborted || options.allowStaleOnFetchRejection;
          const noDelete = allowStale || options.noDeleteOnFetchRejection;
          if (this.valList[index] === p) {
            const del = !noDelete || p.__staleWhileFetching === void 0;
            if (del) {
              this.delete(k);
            } else if (!allowStaleAborted) {
              this.valList[index] = p.__staleWhileFetching;
            }
          }
          if (allowStale) {
            if (options.status && p.__staleWhileFetching !== void 0) {
              options.status.returnedStale = true;
            }
            return p.__staleWhileFetching;
          } else if (p.__returned === p) {
            throw er;
          }
        }, "fetchFail");
        const pcall = /* @__PURE__ */ __name((res, rej) => {
          this.fetchMethod(k, v, fetchOpts).then((v2) => res(v2), rej);
          ac.signal.addEventListener("abort", () => {
            if (!options.ignoreFetchAbort || options.allowStaleOnFetchAbort) {
              res();
              if (options.allowStaleOnFetchAbort) {
                res = /* @__PURE__ */ __name((v2) => cb(v2, true), "res");
              }
            }
          });
        }, "pcall");
        if (options.status) options.status.fetchDispatched = true;
        const p = new Promise(pcall).then(cb, eb);
        p.__abortController = ac;
        p.__staleWhileFetching = v;
        p.__returned = null;
        if (index === void 0) {
          this.set(k, p, { ...fetchOpts.options, status: void 0 });
          index = this.keyMap.get(k);
        } else {
          this.valList[index] = p;
        }
        return p;
      }
      isBackgroundFetch(p) {
        return p && typeof p === "object" && typeof p.then === "function" && Object.prototype.hasOwnProperty.call(
          p,
          "__staleWhileFetching"
        ) && Object.prototype.hasOwnProperty.call(p, "__returned") && (p.__returned === p || p.__returned === null);
      }
      // this takes the union of get() and set() opts, because it does both
      async fetch(k, {
        // get options
        allowStale = this.allowStale,
        updateAgeOnGet = this.updateAgeOnGet,
        noDeleteOnStaleGet = this.noDeleteOnStaleGet,
        // set options
        ttl = this.ttl,
        noDisposeOnSet = this.noDisposeOnSet,
        size = 0,
        sizeCalculation = this.sizeCalculation,
        noUpdateTTL = this.noUpdateTTL,
        // fetch exclusive options
        noDeleteOnFetchRejection = this.noDeleteOnFetchRejection,
        allowStaleOnFetchRejection = this.allowStaleOnFetchRejection,
        ignoreFetchAbort = this.ignoreFetchAbort,
        allowStaleOnFetchAbort = this.allowStaleOnFetchAbort,
        fetchContext = this.fetchContext,
        forceRefresh = false,
        status,
        signal
      } = {}) {
        if (!this.fetchMethod) {
          if (status) status.fetch = "get";
          return this.get(k, {
            allowStale,
            updateAgeOnGet,
            noDeleteOnStaleGet,
            status
          });
        }
        const options = {
          allowStale,
          updateAgeOnGet,
          noDeleteOnStaleGet,
          ttl,
          noDisposeOnSet,
          size,
          sizeCalculation,
          noUpdateTTL,
          noDeleteOnFetchRejection,
          allowStaleOnFetchRejection,
          allowStaleOnFetchAbort,
          ignoreFetchAbort,
          status,
          signal
        };
        let index = this.keyMap.get(k);
        if (index === void 0) {
          if (status) status.fetch = "miss";
          const p = this.backgroundFetch(k, index, options, fetchContext);
          return p.__returned = p;
        } else {
          const v = this.valList[index];
          if (this.isBackgroundFetch(v)) {
            const stale = allowStale && v.__staleWhileFetching !== void 0;
            if (status) {
              status.fetch = "inflight";
              if (stale) status.returnedStale = true;
            }
            return stale ? v.__staleWhileFetching : v.__returned = v;
          }
          const isStale = this.isStale(index);
          if (!forceRefresh && !isStale) {
            if (status) status.fetch = "hit";
            this.moveToTail(index);
            if (updateAgeOnGet) {
              this.updateItemAge(index);
            }
            this.statusTTL(status, index);
            return v;
          }
          const p = this.backgroundFetch(k, index, options, fetchContext);
          const hasStale = p.__staleWhileFetching !== void 0;
          const staleVal = hasStale && allowStale;
          if (status) {
            status.fetch = hasStale && isStale ? "stale" : "refresh";
            if (staleVal && isStale) status.returnedStale = true;
          }
          return staleVal ? p.__staleWhileFetching : p.__returned = p;
        }
      }
      get(k, {
        allowStale = this.allowStale,
        updateAgeOnGet = this.updateAgeOnGet,
        noDeleteOnStaleGet = this.noDeleteOnStaleGet,
        status
      } = {}) {
        const index = this.keyMap.get(k);
        if (index !== void 0) {
          const value = this.valList[index];
          const fetching = this.isBackgroundFetch(value);
          this.statusTTL(status, index);
          if (this.isStale(index)) {
            if (status) status.get = "stale";
            if (!fetching) {
              if (!noDeleteOnStaleGet) {
                this.delete(k);
              }
              if (status) status.returnedStale = allowStale;
              return allowStale ? value : void 0;
            } else {
              if (status) {
                status.returnedStale = allowStale && value.__staleWhileFetching !== void 0;
              }
              return allowStale ? value.__staleWhileFetching : void 0;
            }
          } else {
            if (status) status.get = "hit";
            if (fetching) {
              return value.__staleWhileFetching;
            }
            this.moveToTail(index);
            if (updateAgeOnGet) {
              this.updateItemAge(index);
            }
            return value;
          }
        } else if (status) {
          status.get = "miss";
        }
      }
      connect(p, n) {
        this.prev[n] = p;
        this.next[p] = n;
      }
      moveToTail(index) {
        if (index !== this.tail) {
          if (index === this.head) {
            this.head = this.next[index];
          } else {
            this.connect(this.prev[index], this.next[index]);
          }
          this.connect(this.tail, index);
          this.tail = index;
        }
      }
      get del() {
        deprecatedMethod("del", "delete");
        return this.delete;
      }
      delete(k) {
        let deleted = false;
        if (this.size !== 0) {
          const index = this.keyMap.get(k);
          if (index !== void 0) {
            deleted = true;
            if (this.size === 1) {
              this.clear();
            } else {
              this.removeItemSize(index);
              const v = this.valList[index];
              if (this.isBackgroundFetch(v)) {
                v.__abortController.abort(new Error("deleted"));
              } else {
                this.dispose(v, k, "delete");
                if (this.disposeAfter) {
                  this.disposed.push([v, k, "delete"]);
                }
              }
              this.keyMap.delete(k);
              this.keyList[index] = null;
              this.valList[index] = null;
              if (index === this.tail) {
                this.tail = this.prev[index];
              } else if (index === this.head) {
                this.head = this.next[index];
              } else {
                this.next[this.prev[index]] = this.next[index];
                this.prev[this.next[index]] = this.prev[index];
              }
              this.size--;
              this.free.push(index);
            }
          }
        }
        if (this.disposed) {
          while (this.disposed.length) {
            this.disposeAfter(...this.disposed.shift());
          }
        }
        return deleted;
      }
      clear() {
        for (const index of this.rindexes({ allowStale: true })) {
          const v = this.valList[index];
          if (this.isBackgroundFetch(v)) {
            v.__abortController.abort(new Error("deleted"));
          } else {
            const k = this.keyList[index];
            this.dispose(v, k, "delete");
            if (this.disposeAfter) {
              this.disposed.push([v, k, "delete"]);
            }
          }
        }
        this.keyMap.clear();
        this.valList.fill(null);
        this.keyList.fill(null);
        if (this.ttls) {
          this.ttls.fill(0);
          this.starts.fill(0);
        }
        if (this.sizes) {
          this.sizes.fill(0);
        }
        this.head = 0;
        this.tail = 0;
        this.initialFill = 1;
        this.free.length = 0;
        this.calculatedSize = 0;
        this.size = 0;
        if (this.disposed) {
          while (this.disposed.length) {
            this.disposeAfter(...this.disposed.shift());
          }
        }
      }
      get reset() {
        deprecatedMethod("reset", "clear");
        return this.clear;
      }
      get length() {
        deprecatedProperty("length", "size");
        return this.size;
      }
      static get AbortController() {
        return AC;
      }
      static get AbortSignal() {
        return AS;
      }
    };
    lru_cache_default = LRUCache;
  }
});

// src/server/scramjetRewriter.ts
function applySafeSearchOff(u) {
  try {
    const h = u.hostname.toLowerCase();
    const p = u.pathname;
    for (const rule of SAFE_SEARCH_PARAMS) {
      if (rule.match(h, p, u.searchParams)) {
        u.searchParams.set(rule.key, rule.val);
      }
    }
  } catch {
  }
  return u;
}
function createUrlRewriter(prefix) {
  const cleanPrefix = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return (rawUrl, baseUrl) => {
    const s = String(rawUrl || "").trim();
    if (!s) return rawUrl;
    const lower = s.toLowerCase();
    if (s.startsWith("#") || lower.startsWith("data:") || lower.startsWith("blob:") || lower.startsWith("javascript:") || lower.startsWith("mailto:") || lower.startsWith("tel:") || lower.startsWith("about:") || s.startsWith("/scramjet/") || s.startsWith("/scramjet-http/") || s.startsWith("/api/yt-")) {
      return rawUrl;
    }
    try {
      const resolved = new URL(s, baseUrl);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
        return rawUrl;
      }
      applySafeSearchOff(resolved);
      return `${cleanPrefix}${encodeURIComponent(resolved.href)}`;
    } catch {
      return rawUrl;
    }
  };
}
function decodeProxyTargetUrl(rawOrPath, prefixes = ["/scramjet-http/", "/scramjet/"]) {
  try {
    const raw = String(rawOrPath || "");
    for (const pfx of prefixes) {
      const idx = raw.indexOf(pfx);
      if (idx === -1) continue;
      let after = raw.slice(idx + pfx.length);
      if (!after) return null;
      try {
        after = decodeURIComponent(after);
      } catch {
      }
      const hashIdx = after.indexOf("#");
      const noHash = hashIdx !== -1 ? after.slice(0, hashIdx) : after;
      const qIdx = noHash.indexOf("?");
      const encodedPart = qIdx !== -1 ? noHash.slice(0, qIdx) : noHash;
      const extraQuery = qIdx !== -1 ? noHash.slice(qIdx + 1) : "";
      let decoded = encodedPart.trim();
      try {
        decoded = decodeURIComponent(decoded);
      } catch {
      }
      decoded = decoded.replace(/^https:\/+([^/])/i, "https://$1").replace(/^http:\/+([^/])/i, "http://$1");
      if (!/^https?:\/\//i.test(decoded)) {
        if (decoded.startsWith("//")) decoded = `https:${decoded}`;
        else if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$|:|\?)/i.test(decoded)) decoded = `https://${decoded}`;
        else {
          const match = decoded.match(/(https?:\/\/[^\s]+)/i);
          if (match && match[1]) {
            decoded = match[1];
          } else {
            return null;
          }
        }
      }
      if (extraQuery) {
        try {
          const parsedBase = new URL(decoded);
          const filteredPairs = extraQuery.split("&").filter((pair) => pair && !/^__sj_(?:boot|mode)=/i.test(pair));
          if (filteredPairs.length > 0) {
            const extraParams = new URLSearchParams(filteredPairs.join("&"));
            extraParams.forEach((v, k) => {
              parsedBase.searchParams.set(k, v);
            });
            decoded = parsedBase.href;
          }
        } catch {
        }
      }
      const parsed = new URL(decoded);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return applySafeSearchOff(parsed);
    }
  } catch {
  }
  return null;
}
function collectPatternNames(pattern, target) {
  if (!pattern || typeof pattern !== "object") return;
  switch (pattern.type) {
    case "Identifier":
      if (pattern.name) target.add(pattern.name);
      break;
    case "ObjectPattern":
      for (const prop of pattern.properties || []) {
        collectPatternNames(prop.type === "RestElement" ? prop.argument : prop.value, target);
      }
      break;
    case "ArrayPattern":
      for (const el of pattern.elements || []) {
        collectPatternNames(el, target);
      }
      break;
    case "AssignmentPattern":
      collectPatternNames(pattern.left, target);
      break;
    case "RestElement":
      collectPatternNames(pattern.argument, target);
      break;
  }
}
function collectFunctionScopeNames(fnNode) {
  const names = /* @__PURE__ */ new Set();
  for (const param of fnNode.params || []) {
    collectPatternNames(param, names);
  }
  if (fnNode.id?.name) {
    names.add(fnNode.id.name);
  }
  const scanBody = /* @__PURE__ */ __name((node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression") {
      if (node.type === "FunctionDeclaration" && node.id?.name) {
        names.add(node.id.name);
      }
      return;
    }
    if (node.type === "VariableDeclaration") {
      for (const decl of node.declarations || []) {
        collectPatternNames(decl.id, names);
      }
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "range" || key === "type") continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) scanBody(item);
      } else if (val && typeof val === "object" && typeof val.type === "string") {
        scanBody(val);
      }
    }
  }, "scanBody");
  if (fnNode.body) scanBody(fnNode.body);
  return names;
}
function applyPatches(code, patches) {
  if (!patches.length) return code;
  patches.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlapping = [];
  let cursor = -1;
  for (const p of patches) {
    if (p.start < cursor) continue;
    nonOverlapping.push(p);
    cursor = p.end;
  }
  let out = "";
  let lastIdx = 0;
  for (const p of nonOverlapping) {
    out += code.slice(lastIdx, p.start) + p.text;
    lastIdx = p.end;
  }
  out += code.slice(lastIdx);
  return out;
}
function quickHashStr(s) {
  let h = 2166136261;
  const step = s.length > 4096 ? Math.floor(s.length / 512) : 1;
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${s.length}:${h >>> 0}`;
}
function rewriteLargeBundleFast(code) {
  return code.replace(/(?<![.\w$])(?:window\.document|window|document|top|parent|self|globalThis)\.location\s*=(?!=)/g, (m) => {
    const target = m.slice(0, m.indexOf("=")).trim();
    return `(globalThis.__sj$?globalThis.__sj$.loc():${target}).href=`;
  }).replace(/(?<![.\w$])window\.document\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():window.document.location)").replace(/(?<![.\w$])window\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():window.location)").replace(/(?<![.\w$])self\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():self.location)").replace(/(?<![.\w$])globalThis\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():globalThis.location)").replace(/(?<![.\w$])document\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():document.location)").replace(/(?<![.\w$])top\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():top.location)").replace(/(?<![.\w$])parent\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.loc():parent.location)").replace(/(?<![.\w$])window\.top(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.top():window.top)").replace(/(?<![.\w$])self\.top(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.top():self.top)").replace(/(?<![.\w$])window\.parent(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.parent():window.parent)").replace(/(?<![.\w$])self\.parent(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.parent():self.parent)").replace(/(?<![.\w$])window\.frameElement(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.frame():window.frameElement)").replace(/(?<![.\w$])document\.domain(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.domain():document.domain)").replace(/(?<![.\w$])document\.cookie(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.cookie():document.cookie)").replace(/(?<![.\w$])document\.referrer(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.ref():document.referrer)").replace(/(?<![.\w$])document\.URL(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.docUrl():document.URL)").replace(/(?<![.\w$])document\.documentURI(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, "(globalThis.__sj$?globalThis.__sj$.docUrl():document.documentURI)");
}
function rewriteJs(code, options) {
  if (!code || typeof code !== "string") return code;
  const prefix = options?.prefix || "/scramjet-http/";
  const rewriteUrl = options?.baseUrl ? createUrlRewriter(prefix) : null;
  if (!/\b(?:location|top|parent|frameElement|domain|cookie|referrer|documentURI|URL|postMessage|import|eval|origin)\b/.test(
    code
  )) {
    return code;
  }
  const cacheable = code.length >= 512 && code.length <= 4 * 1024 * 1024;
  const cacheKey = cacheable ? `${prefix}|${options?.isModule ? "m" : "s"}|${options?.baseUrl?.origin || ""}|${quickHashStr(code)}` : "";
  if (cacheKey) {
    const hit = JS_REWRITE_CACHE.get(cacheKey);
    if (hit !== void 0) return hit;
  }
  const isEdgeWorker = typeof globalThis.WebSocketPair !== "undefined";
  const astMaxBytes = isEdgeWorker ? 35e4 : 22e5;
  if (code.length > astMaxBytes) {
    const fastOut = rewriteLargeBundleFast(code);
    if (cacheKey) JS_REWRITE_CACHE.set(cacheKey, fastOut);
    return fastOut;
  }
  let ast;
  const parseOpts = { ranges: true, next: true, raw: false, webcompat: true };
  try {
    ast = options?.isModule ? parseModule(code, parseOpts) : parseScript(code, parseOpts);
  } catch {
    try {
      ast = options?.isModule ? parseScript(code, parseOpts) : parseModule(code, parseOpts);
    } catch {
      return code;
    }
  }
  const patches = [];
  const scopeStack = [/* @__PURE__ */ new Set()];
  for (const stmt of ast.body || []) {
    if (stmt.type === "FunctionDeclaration" && stmt.id?.name) scopeStack[0].add(stmt.id.name);
    else if (stmt.type === "ClassDeclaration" && stmt.id?.name) scopeStack[0].add(stmt.id.name);
    else if (stmt.type === "VariableDeclaration") {
      for (const decl of stmt.declarations || []) collectPatternNames(decl.id, scopeStack[0]);
    } else if (stmt.type === "ImportDeclaration") {
      for (const spec of stmt.specifiers || []) {
        if (spec.local?.name) scopeStack[0].add(spec.local.name);
      }
    }
  }
  const isShadowed = /* @__PURE__ */ __name((name) => {
    for (let i = scopeStack.length - 1; i >= 0; i--) {
      if (scopeStack[i].has(name)) return true;
    }
    return false;
  }, "isShadowed");
  const addPatch = /* @__PURE__ */ __name((start, end, text) => {
    if (typeof start === "number" && typeof end === "number" && start >= 0 && end >= start) {
      patches.push({ start, end, text });
    }
  }, "addPatch");
  const walk = /* @__PURE__ */ __name((node, parentNode, parentKey) => {
    if (!node || typeof node !== "object") return;
    if ((node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") && node.source && typeof node.source.value === "string") {
      const sVal = node.source.value;
      if (!sVal.startsWith("/scramjet/") && !sVal.startsWith("/scramjet-http/") && typeof node.source.start === "number" && typeof node.source.end === "number") {
        const rewrittenSpec = rewriteUrl && options?.baseUrl ? rewriteUrl(sVal, options.baseUrl) : sVal;
        addPatch(node.source.start, node.source.end, JSON.stringify(rewrittenSpec));
      }
    }
    if (node.type === "ObjectPattern" || node.type === "ArrayPattern" || node.type === "RestElement") {
      if (node.type === "ObjectPattern") {
        for (const prop of node.properties || []) {
          if (prop.type === "RestElement") continue;
          if (prop.computed && prop.key) walk(prop.key, prop, "key");
          if (prop.value?.type === "AssignmentPattern") {
            if (prop.value.right) walk(prop.value.right, prop.value, "right");
          } else if (prop.value) {
            walk(prop.value, prop, "value");
          }
        }
      } else if (node.type === "ArrayPattern") {
        for (const el of node.elements || []) {
          if (!el) continue;
          if (el.type === "AssignmentPattern") {
            if (el.right) walk(el.right, el, "right");
          } else {
            walk(el, node, "elements");
          }
        }
      }
      return;
    }
    if (node.type === "ImportExpression" && node.source) {
      const srcExpr = rewriteSubExpr(node.source, node, "source");
      addPatch(
        node.source.start,
        node.source.end,
        `(globalThis.__sj$?globalThis.__sj$.url(${srcExpr}):${srcExpr})`
      );
      return;
    }
    if (node.type === "CallExpression" && node.callee?.type === "Identifier" && node.callee.name === "eval" && !isShadowed("eval") && node.arguments?.length === 1) {
      const arg = node.arguments[0];
      const argSrc = rewriteSubExpr(arg, node, "arguments");
      addPatch(
        arg.start,
        arg.end,
        `(globalThis.__sj$?globalThis.__sj$.rewriteJs(${argSrc}):${argSrc})`
      );
      return;
    }
    if (node.type === "CallExpression" && node.callee?.type === "MemberExpression" && node.callee.object?.type !== "Super" && !node.callee.computed && node.callee.property?.type === "Identifier" && node.callee.property.name === "postMessage" && !node.optional) {
      const targetSrc = rewriteSubExpr(node.callee.object, node.callee, "object");
      const argsSrc = (node.arguments || []).map((a) => rewriteSubExpr(a, node, "arguments")).join(",");
      const callArgs = argsSrc ? `${targetSrc},${argsSrc}` : targetSrc;
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.postMsg(${callArgs}):(${targetSrc}).postMessage(${argsSrc}))`
      );
      return;
    }
    if (node.type === "AssignmentExpression" && node.operator === "=" && node.left?.type === "Identifier" && node.left.name === "location" && !isShadowed("location")) {
      const rhsSrc = rewriteSubExpr(node.right, node, "right");
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.setLoc(${rhsSrc}):(location=${rhsSrc}))`
      );
      return;
    }
    if (node.type === "AssignmentExpression" && node.operator === "=" && node.left?.type === "MemberExpression" && node.left.object?.type !== "Super" && !node.left.computed && node.left.property?.type === "Identifier" && INTERCEPTED_ASSIGNMENTS.has(node.left.property.name)) {
      const propName = node.left.property.name;
      const objSrc = rewriteSubExpr(node.left.object, node.left, "object");
      const rhsSrc = rewriteSubExpr(node.right, node, "right");
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.setMember(${objSrc},${JSON.stringify(propName)},${rhsSrc}):((${objSrc}).${propName}=${rhsSrc}))`
      );
      return;
    }
    const isNonRvalueTarget = parentNode?.type === "AssignmentExpression" && parentKey === "left" || parentNode?.type === "UpdateExpression" && parentKey === "argument" || parentNode?.type === "UnaryExpression" && parentNode.operator === "delete" && parentKey === "argument" || parentNode?.type === "ForInStatement" && parentKey === "left" || parentNode?.type === "ForOfStatement" && parentKey === "left" || parentNode?.type === "AssignmentPattern" && parentKey === "left" || parentNode?.type === "ArrayPattern" || parentNode?.type === "ObjectPattern" || parentNode?.type === "RestElement";
    if (node.type === "MemberExpression" && node.object?.type !== "Super" && !node.computed && node.property?.type === "Identifier" && INTERCEPTED_MEMBERS.has(node.property.name) && !isNonRvalueTarget && !(parentNode?.type === "CallExpression" && parentKey === "callee") && !node.optional) {
      const propName = node.property.name;
      const objSrc = rewriteSubExpr(node.object, node, "object");
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.member(${objSrc},${JSON.stringify(propName)}):(${objSrc}).${propName})`
      );
      return;
    }
    if (node.type === "Identifier" && TRACKED_IDENTIFIERS.has(node.name) && !isShadowed(node.name)) {
      const skip = isNonRvalueTarget || parentNode?.type === "MemberExpression" && parentKey === "property" && !parentNode.computed || parentNode?.type === "Property" && parentKey === "key" && !parentNode.computed && !parentNode.shorthand || parentNode?.type === "MethodDefinition" && parentKey === "key" && !parentNode.computed || parentNode?.type === "PropertyDefinition" && parentKey === "key" && !parentNode.computed || parentNode?.type === "VariableDeclarator" && parentKey === "id" || parentNode?.type === "FunctionDeclaration" && parentKey === "id" || parentNode?.type === "FunctionExpression" && parentKey === "id" || parentNode?.type === "ClassDeclaration" && parentKey === "id" || parentNode?.type === "ClassExpression" && parentKey === "id" || parentNode?.type === "LabeledStatement" && parentKey === "label" || parentNode?.type === "BreakStatement" && parentKey === "label" || parentNode?.type === "ContinueStatement" && parentKey === "label" || parentNode?.type === "ImportSpecifier" || parentNode?.type === "ImportDefaultSpecifier" || parentNode?.type === "ImportNamespaceSpecifier" || parentNode?.type === "ExportSpecifier";
      if (!skip) {
        if (parentNode?.type === "Property" && parentNode.shorthand && parentKey === "value") {
          addPatch(
            node.start,
            node.end,
            `${node.name}:(globalThis.__sj$?globalThis.__sj$.global(${JSON.stringify(node.name)},${node.name}):${node.name})`
          );
        } else {
          addPatch(
            node.start,
            node.end,
            `(globalThis.__sj$?globalThis.__sj$.global(${JSON.stringify(node.name)},${node.name}):${node.name})`
          );
        }
        return;
      }
    }
    let pushedScope = false;
    if (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression") {
      scopeStack.push(collectFunctionScopeNames(node));
      pushedScope = true;
    } else if (node.type === "BlockStatement" || node.type === "ForStatement" || node.type === "ForInStatement" || node.type === "ForOfStatement") {
      const blockScope = /* @__PURE__ */ new Set();
      const bodyList = Array.isArray(node.body) ? node.body : [];
      for (const stmt of bodyList) {
        if (stmt?.type === "VariableDeclaration" && stmt.kind !== "var") {
          for (const decl of stmt.declarations || []) collectPatternNames(decl.id, blockScope);
        } else if (stmt?.type === "ClassDeclaration" && stmt.id?.name) {
          blockScope.add(stmt.id.name);
        }
      }
      if (node.init?.type === "VariableDeclaration" && Array.isArray(node.init.declarations)) {
        for (const decl of node.init.declarations) collectPatternNames(decl.id, blockScope);
      }
      if (node.left?.type === "VariableDeclaration" && Array.isArray(node.left.declarations)) {
        for (const decl of node.left.declarations) collectPatternNames(decl.id, blockScope);
      }
      if (blockScope.size > 0) {
        scopeStack.push(blockScope);
        pushedScope = true;
      }
    } else if (node.type === "CatchClause" && node.param) {
      const catchScope = /* @__PURE__ */ new Set();
      collectPatternNames(node.param, catchScope);
      scopeStack.push(catchScope);
      pushedScope = true;
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "range" || key === "start" || key === "end" || key === "type") continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === "object" && typeof item.type === "string") {
            walk(item, node, key);
          }
        }
      } else if (val && typeof val === "object" && typeof val.type === "string") {
        walk(val, node, key);
      }
    }
    if (pushedScope) scopeStack.pop();
  }, "walk");
  function rewriteSubExpr(exprNode, parentNode, parentKey) {
    if (!exprNode || typeof exprNode.start !== "number" || typeof exprNode.end !== "number") return "undefined";
    const savedLen = patches.length;
    walk(exprNode, parentNode, parentKey);
    if (patches.length === savedLen) return code.slice(exprNode.start, exprNode.end);
    const subPatches = patches.splice(savedLen).map((p) => ({
      start: p.start - exprNode.start,
      end: p.end - exprNode.start,
      text: p.text
    }));
    return applyPatches(code.slice(exprNode.start, exprNode.end), subPatches);
  }
  __name(rewriteSubExpr, "rewriteSubExpr");
  walk(ast, null, "");
  const result = applyPatches(code, patches);
  if (cacheKey) JS_REWRITE_CACHE.set(cacheKey, result);
  return result;
}
function rewriteCss(css, baseUrl, prefix = "/scramjet-http/") {
  if (!css || typeof css !== "string") return css;
  const rewriteUrl = createUrlRewriter(prefix);
  return css.replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/gi, (_m, q, rawUrl) => {
    const rewritten = rewriteUrl(rawUrl, baseUrl);
    return `url(${q || '"'}${rewritten}${q || '"'})`;
  }).replace(/@import\s+(['"])([^'"]+)\1/gi, (_m, q, rawUrl) => {
    const rewritten = rewriteUrl(rawUrl, baseUrl);
    return `@import ${q}${rewritten}${q}`;
  });
}
function rewriteSrcset(srcset, baseUrl, rewriteUrl) {
  return srcset.split(",").map((entry) => {
    const trimmed = entry.trim();
    if (!trimmed) return trimmed;
    const parts = trimmed.split(/\s+/);
    if (parts[0]) parts[0] = rewriteUrl(parts[0], baseUrl);
    return parts.join(" ");
  }).join(", ");
}
function buildHttpFallbackClientShim(targetHref, prefix, cookieDump) {
  return `<script data-scramjet-http-shim="true">
(function(){
  if (window.__sj$) return;
  var realBase = new URL(${JSON.stringify(targetHref)});
  var pfx = ${JSON.stringify(prefix)};
  var rawCookieDump = ${JSON.stringify(cookieDump)};
  var memCookies = {};
  try { memCookies = rawCookieDump ? JSON.parse(rawCookieDump) : {}; } catch(e) {}

  function rwUrl(u) {
    if (!u || typeof u !== 'string') return u;
    var s = u.trim();
    var l = s.toLowerCase();
    if (!s || s[0] === '#' || l.indexOf('data:') === 0 || l.indexOf('blob:') === 0 || l.indexOf('javascript:') === 0 || l.indexOf('mailto:') === 0 || l.indexOf('about:') === 0 || s.indexOf('/scramjet/') === 0 || s.indexOf('/scramjet-http/') === 0 || s.indexOf('/api/yt-') === 0) return s;
    try {
      var abs = new URL(s, realBase);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return s;
      return pfx + encodeURIComponent(abs.href);
    } catch(e) { return s; }
  }

  function unRw(s) {
    try {
      var i = String(s).indexOf(pfx);
      if (i !== -1) {
        var dec = decodeURIComponent(String(s).slice(i + pfx.length).split('#')[0].split('?')[0]);
        if (/^https?:\\/\\//i.test(dec)) return dec;
      }
    } catch(e) {}
    return realBase.href;
  }

  var locProxy = {
    get href() { return realBase.href; },
    set href(v) { location.href = rwUrl(v); },
    get origin() { return realBase.origin; },
    get protocol() { return realBase.protocol; },
    get host() { return realBase.host; },
    get hostname() { return realBase.hostname; },
    get port() { return realBase.port; },
    get pathname() { return realBase.pathname; },
    set pathname(v) { var n = new URL(realBase.href); n.pathname = v; location.href = rwUrl(n.href); },
    get search() { return realBase.search; },
    set search(v) { var n = new URL(realBase.href); n.search = v; location.href = rwUrl(n.href); },
    get hash() { return location.hash; },
    set hash(v) { location.hash = v; },
    assign: function(v) { location.assign(rwUrl(v)); },
    replace: function(v) { location.replace(rwUrl(v)); },
    reload: function() { location.reload(); },
    toString: function() { return realBase.href; }
  };

  function getCookieStr() {
    var out = [];
    for (var k in memCookies) {
      var c = memCookies[k];
      if (c && c.name) out.push(c.name + '=' + c.value);
    }
    return out.join('; ');
  }

  function setCookieStr(v) {
    var first = String(v || '').split(';')[0];
    var eq = first.indexOf('=');
    if (eq > 0) {
      var name = first.slice(0, eq).trim();
      var val = first.slice(eq + 1).trim();
      memCookies[realBase.hostname + '|/|' + name] = { name: name, value: val, domain: realBase.hostname, path: '/' };
      try {
        fetch('/__scramjet_cookie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUrl: realBase.href, cookie: v }),
          keepalive: true
        }).catch(function(){});
      } catch(e) {}
    }
  }

  globalThis.__sj$ = {
    loc: function() { return locProxy; },
    top: function() { return window; },
    parent: function() { return window; },
    frame: function() { return null; },
    domain: function() { return realBase.hostname; },
    cookie: getCookieStr,
    ref: function() { return ''; },
    docUrl: function() { return unRw(location.href); },
    url: rwUrl,
    rewriteJs: function(c) { return c; },
    postMsg: function(t) { return t && t.postMessage ? t.postMessage.apply(t, Array.prototype.slice.call(arguments, 1)) : undefined; },
    setLoc: function(v) { location.href = rwUrl(v); },
    setMember: function(o, k, v) {
      if (k === 'location') { location.href = rwUrl(v); return v; }
      if (k === 'cookie' && o === document) { setCookieStr(v); return v; }
      if (k === 'domain' && o === document) { return v; }
      o[k] = v; return v;
    },
    member: function(o, k) {
      if ((o === window || o === document || o === self) && k === 'location') return locProxy;
      if ((o === window || o === self) && (k === 'top' || k === 'parent')) return window;
      if ((o === window || o === self) && k === 'frameElement') return null;
      if ((o === window || o === self) && k === 'origin') return realBase.origin;
      if (o === document && k === 'cookie') return getCookieStr();
      if (o === document && k === 'domain') return realBase.hostname;
      if (o === document && (k === 'URL' || k === 'documentURI')) return unRw(location.href);
      return o[k];
    },
    global: function(k, fallback) {
      if (k === 'location') return locProxy;
      if (k === 'top' || k === 'parent') return window;
      if (k === 'frameElement') return null;
      return fallback;
    }
  };

  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string') input = rwUrl(input);
        else if (input instanceof Request) input = new Request(rwUrl(input.url), input);
      } catch(e) {}
      return origFetch.call(this, input, init);
    };
  }
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(m, u) {
    var args = Array.prototype.slice.call(arguments);
    if (typeof u === 'string') args[1] = rwUrl(u);
    return origOpen.apply(this, args);
  };
  var origPush = history.pushState;
  history.pushState = function(s, t, u) {
    return origPush.call(this, s, t, u ? rwUrl(String(u)) : u);
  };
  var origReplace = history.replaceState;
  history.replaceState = function(s, t, u) {
    return origReplace.call(this, s, t, u ? rwUrl(String(u)) : u);
  };
})();
<\/script>`;
}
function rewriteHtml(html, targetUrl, options) {
  if (!html || typeof html !== "string") return html;
  const prefix = options?.prefix || "/scramjet-http/";
  const rewriteUrl = createUrlRewriter(prefix);
  let out = html;
  const stashedScripts = [];
  out = out.replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi, (_m, open, attrs, body, close) => {
    const idx = stashedScripts.length;
    stashedScripts.push({ open, attrs: attrs || "", body: body || "", close });
    return `\0SJ_SCRIPT_${idx}\0`;
  });
  const stashedStyles = [];
  out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open, body, close) => {
    const idx = stashedStyles.length;
    stashedStyles.push({ open, body: body || "", close });
    return `\0SJ_STYLE_${idx}\0`;
  });
  let resolveBase = targetUrl;
  const baseHrefMatch = out.match(/<base\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (baseHrefMatch) {
    const rawBaseHref = (baseHrefMatch[1] ?? baseHrefMatch[2] ?? baseHrefMatch[3] ?? "").trim();
    if (rawBaseHref) {
      try {
        resolveBase = new URL(rawBaseHref, targetUrl);
      } catch {
      }
    }
  }
  out = out.replace(
    /<meta[^>]+http-equiv\s*=\s*["']?\s*(?:Content-Security-Policy|X-Frame-Options)\s*["']?[^>]*>/gi,
    ""
  );
  out = out.replace(
    /(<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh\s*["']?[^>]*\bcontent\s*=\s*)(["'])([^"']*)\2/gi,
    (_m, pre, q, contentVal) => {
      const updatedContent = String(contentVal).replace(
        /(url\s*=\s*)([^\s;"']+)/i,
        (_m2, uPre, rawU) => `${uPre}${rewriteUrl(rawU, resolveBase)}`
      );
      return `${pre}${q}${updatedContent}${q}`;
    }
  );
  out = out.replace(/<base\b[^>]*>/gi, "");
  out = out.replace(/\s+(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const decodeAttrEntities = /* @__PURE__ */ __name((v) => v.replace(/&amp;/gi, "&").replace(/&#38;/g, "&"), "decodeAttrEntities");
  const rewriteTagUrlAttrs = /* @__PURE__ */ __name((chunk) => {
    return chunk.replace(
      /(\s(?:href|src|action|formaction|poster|data-src|data-href)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
      (_m, attrPrefix, dq, sq, uq) => {
        const val = decodeAttrEntities(dq !== void 0 ? dq : sq !== void 0 ? sq : uq);
        const quote = dq !== void 0 ? '"' : sq !== void 0 ? "'" : '"';
        return `${attrPrefix}${quote}${rewriteUrl(val, resolveBase)}${quote}`;
      }
    ).replace(/(\ssrcset\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, attrPrefix, dq, sq) => {
      const val = decodeAttrEntities(dq !== void 0 ? dq : sq);
      const quote = dq !== void 0 ? '"' : "'";
      return `${attrPrefix}${quote}${rewriteSrcset(val, resolveBase, rewriteUrl)}${quote}`;
    });
  }, "rewriteTagUrlAttrs");
  out = rewriteTagUrlAttrs(out);
  out = out.replace(/(\sstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, attrPrefix, dq, sq) => {
    const val = dq !== void 0 ? dq : sq;
    const quote = dq !== void 0 ? '"' : "'";
    return `${attrPrefix}${quote}${rewriteCss(val, resolveBase, prefix)}${quote}`;
  });
  out = out.replace(/\u0000SJ_STYLE_(\d+)\u0000/g, (_m, idStr) => {
    const entry = stashedStyles[Number(idStr)];
    if (!entry) return "";
    return `${entry.open}${rewriteCss(entry.body, targetUrl, prefix)}${entry.close}`;
  });
  out = out.replace(/\u0000SJ_SCRIPT_(\d+)\u0000/g, (_m, idStr) => {
    const entry = stashedScripts[Number(idStr)];
    if (!entry) return "";
    const cleanOpen = rewriteTagUrlAttrs(
      entry.open.replace(/\s+(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    );
    const trimmed = String(entry.body || "").trim();
    if (!trimmed) return `${cleanOpen}${entry.body}${entry.close}`;
    const typeMatch = String(entry.attrs || "").match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const scriptType = (typeMatch ? typeMatch[1] || typeMatch[2] || typeMatch[3] || "" : "").toLowerCase();
    if (scriptType === "importmap") {
      try {
        const mapJson = JSON.parse(trimmed);
        if (mapJson && typeof mapJson.imports === "object") {
          for (const k of Object.keys(mapJson.imports)) {
            mapJson.imports[k] = rewriteUrl(mapJson.imports[k], targetUrl);
          }
        }
        return `${cleanOpen}${JSON.stringify(mapJson)}${entry.close}`;
      } catch {
        return `${cleanOpen}${entry.body}${entry.close}`;
      }
    }
    if (scriptType && scriptType !== "text/javascript" && scriptType !== "application/javascript" && scriptType !== "module") {
      return `${cleanOpen}${entry.body}${entry.close}`;
    }
    const rewrittenBody = rewriteJs(entry.body, { isModule: scriptType === "module", baseUrl: targetUrl, prefix });
    return `${cleanOpen}${rewrittenBody}${entry.close}`;
  });
  const injection = buildHttpFallbackClientShim(targetUrl.href, prefix, options?.cookieDump || "");
  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (m) => `${m}${injection}`);
  } else if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${injection}</head>`);
  } else {
    out = `${injection}${out}`;
  }
  return out;
}
function rewriteJsWithEsmUrls(code, baseUrl, prefix = "/scramjet-http/", isModule = false) {
  return rewriteJs(code, { isModule, baseUrl, prefix });
}
var SAFE_SEARCH_PARAMS, TRACKED_IDENTIFIERS, INTERCEPTED_MEMBERS, INTERCEPTED_ASSIGNMENTS, JS_REWRITE_CACHE;
var init_scramjetRewriter = __esm({
  "src/server/scramjetRewriter.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_meriyah();
    init_lru_cache();
    SAFE_SEARCH_PARAMS = [
      {
        match: /* @__PURE__ */ __name((h, p, sp) => (h === "google.com" || h.endsWith(".google.com")) && (p === "/search" || sp.has("q")), "match"),
        key: "safe",
        val: "off"
      },
      {
        match: /* @__PURE__ */ __name((h, p, sp) => (h === "duckduckgo.com" || h.endsWith(".duckduckgo.com")) && (sp.has("q") || p === "/"), "match"),
        key: "kp",
        val: "-2"
      },
      {
        match: /* @__PURE__ */ __name((h, p) => (h === "bing.com" || h.endsWith(".bing.com")) && p.startsWith("/search"), "match"),
        key: "adlt",
        val: "off"
      }
    ];
    __name(applySafeSearchOff, "applySafeSearchOff");
    __name(createUrlRewriter, "createUrlRewriter");
    __name(decodeProxyTargetUrl, "decodeProxyTargetUrl");
    __name(collectPatternNames, "collectPatternNames");
    __name(collectFunctionScopeNames, "collectFunctionScopeNames");
    TRACKED_IDENTIFIERS = /* @__PURE__ */ new Set(["location", "top", "parent", "frameElement"]);
    INTERCEPTED_MEMBERS = /* @__PURE__ */ new Set([
      "location",
      "top",
      "parent",
      "frameElement",
      "origin",
      "domain",
      "cookie",
      "referrer",
      "URL",
      "documentURI"
    ]);
    INTERCEPTED_ASSIGNMENTS = /* @__PURE__ */ new Set(["location", "domain", "cookie"]);
    __name(applyPatches, "applyPatches");
    JS_REWRITE_CACHE = new lru_cache_default({ max: 160 });
    __name(quickHashStr, "quickHashStr");
    __name(rewriteLargeBundleFast, "rewriteLargeBundleFast");
    __name(rewriteJs, "rewriteJs");
    __name(rewriteCss, "rewriteCss");
    __name(rewriteSrcset, "rewriteSrcset");
    __name(buildHttpFallbackClientShim, "buildHttpFallbackClientShim");
    __name(rewriteHtml, "rewriteHtml");
    __name(rewriteJsWithEsmUrls, "rewriteJsWithEsmUrls");
  }
});

// worker/scramjetEdgeProxy.ts
var scramjetEdgeProxy_exports = {};
__export(scramjetEdgeProxy_exports, {
  SCRAMJET_HTTP_PREFIX: () => SCRAMJET_HTTP_PREFIX,
  handleScramjetCookieEndpoint: () => handleScramjetCookieEndpoint,
  handleScramjetEdgeProxy: () => handleScramjetEdgeProxy
});
function isBlockedPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "0.0.0.0" || h === "::1" || h.endsWith(".local") || h.endsWith(".internal")) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) {
    return true;
  }
  return false;
}
function getOrCreateSessionId(request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)scramjet_sid=([^;]+)/);
  if (match && match[1]) {
    try {
      const val = decodeURIComponent(match[1].trim());
      if (val && /^[a-zA-Z0-9._-]{4,64}$/.test(val)) {
        return { sid: val, isNew: false };
      }
    } catch {
    }
  }
  const sid = `sj_${crypto.randomUUID().replace(/-/g, "")}`;
  return { sid, isNew: true };
}
async function loadCookieJar(sid, env2) {
  let jar = edgeCookieMemory.get(sid) || {};
  if (env2?.SIGNALING_HUB) {
    try {
      const hub = env2.SIGNALING_HUB.get(env2.SIGNALING_HUB.idFromName("global"));
      const res = await hub.fetch(new Request(`https://hub.internal/api/ws-db/rh-cookies?key=${encodeURIComponent(sid)}`));
      if (res.ok) {
        const data = await res.json();
        if (data?.cookies && typeof data.cookies === "object") {
          jar = { ...data.cookies, ...jar };
          edgeCookieMemory.set(sid, jar);
          return jar;
        }
      }
    } catch {
    }
  }
  try {
    const cache = caches?.default;
    if (cache) {
      const cached = await cache.match(`https://scramjet-cookies.internal/${encodeURIComponent(sid)}`);
      if (cached) {
        const data = await cached.json();
        if (data && typeof data === "object") {
          jar = { ...data, ...jar };
          edgeCookieMemory.set(sid, jar);
        }
      }
    }
  } catch {
  }
  return jar;
}
async function persistCookies(sid, incoming, env2) {
  const existing = await loadCookieJar(sid, env2);
  const merged = { ...existing, ...incoming };
  if (edgeCookieMemory.size > 200) {
    const oldestKey = edgeCookieMemory.keys().next().value;
    if (oldestKey) edgeCookieMemory.delete(oldestKey);
  }
  edgeCookieMemory.set(sid, merged);
  if (env2?.SIGNALING_HUB) {
    try {
      const hub = env2.SIGNALING_HUB.get(env2.SIGNALING_HUB.idFromName("global"));
      await hub.fetch(
        new Request("https://hub.internal/api/ws-db/rh-cookies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: sid, cookies: merged })
        })
      );
    } catch {
    }
  }
  try {
    const cache = caches?.default;
    if (cache) {
      await cache.put(
        `https://scramjet-cookies.internal/${encodeURIComponent(sid)}`,
        new Response(JSON.stringify(merged), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=315360000"
          }
        })
      );
    }
  } catch {
  }
  return merged;
}
function parseRawCookieToEntry(targetUrl, rawCookie) {
  const parts = String(rawCookie || "").split(";").map((p) => p.trim());
  if (!parts[0] || !parts[0].includes("=")) return null;
  const eq = parts[0].indexOf("=");
  const name = parts[0].slice(0, eq).trim();
  const value = parts[0].slice(eq + 1).trim();
  if (!name) return null;
  let domain2 = targetUrl.hostname.toLowerCase();
  let cookiePath = "/";
  for (let i = 1; i < parts.length; i++) {
    const attr = parts[i];
    const aEq = attr.indexOf("=");
    const aKey = (aEq !== -1 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
    const aVal = aEq !== -1 ? attr.slice(aEq + 1).trim() : "";
    if (aKey === "domain" && aVal) {
      domain2 = aVal.replace(/^\./, "").toLowerCase();
    } else if (aKey === "path" && aVal) {
      cookiePath = aVal;
    }
  }
  return [`${domain2}|${cookiePath}|${name}`, { name, value, domain: domain2, path: cookiePath }];
}
function extractSetCookieList(headers) {
  const anyH = headers;
  if (typeof anyH.getSetCookie === "function") {
    try {
      const list = anyH.getSetCookie();
      if (Array.isArray(list)) return list;
    } catch {
    }
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}
function buildCookieHeaderForTarget(jar, targetUrl) {
  const host = targetUrl.hostname.toLowerCase();
  const pathname = targetUrl.pathname || "/";
  const pairs = [];
  let hasConsent = false;
  let hasSocs = false;
  let hasPref = false;
  for (const c of Object.values(jar)) {
    if (!c || !c.name) continue;
    const dom = String(c.domain || "").toLowerCase();
    if ((!dom || host === dom || host.endsWith("." + dom)) && (!c.path || pathname.startsWith(c.path))) {
      const upper = c.name.toUpperCase();
      if (upper === "CONSENT") hasConsent = true;
      if (upper === "SOCS") hasSocs = true;
      if (upper === "PREF") hasPref = true;
      pairs.push(`${c.name}=${c.value}`);
    }
  }
  if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be") {
    if (!hasConsent) pairs.push("CONSENT=YES+cb.20210328-17-p0.en+FX+299");
    if (!hasSocs) pairs.push("SOCS=CAISHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg");
    if (!hasPref) pairs.push("PREF=f6=40000000&hl=en&gl=US");
  }
  return enforceSafeSearchOffCookieString(targetUrl.hostname, pairs.join("; "));
}
function dumpCookiesForHost(jar, targetUrl) {
  const host = targetUrl.hostname.toLowerCase();
  const out = {};
  for (const [k, c] of Object.entries(jar)) {
    if (!c || !c.name) continue;
    const dom = String(c.domain || "").toLowerCase();
    if (!dom || host === dom || host.endsWith("." + dom)) {
      out[k] = c;
    }
  }
  return JSON.stringify(out);
}
async function handleScramjetCookieEndpoint(request, env2) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false }), { status: 405, headers: { "Content-Type": "application/json" } });
  }
  try {
    const body = await request.json().catch(() => ({}));
    const rawTarget = String(body?.targetUrl || "");
    const rawCookie = String(body?.cookie || "");
    if (!rawTarget || !rawCookie) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const targetUrl = new URL(rawTarget);
    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:" || isBlockedPrivateHost(targetUrl.hostname)) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const parsed = parseRawCookieToEntry(targetUrl, rawCookie);
    if (!parsed) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const { sid } = getOrCreateSessionId(request);
    await persistCookies(sid, { [parsed[0]]: parsed[1] }, env2);
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": `scramjet_sid=${encodeURIComponent(sid)}; Path=/; Max-Age=315360000; SameSite=Lax`
      }
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { "Content-Type": "application/json" } });
  }
}
async function handleScramjetEdgeProxy(request, env2, waitUntil) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }
  const reqUrl = new URL(request.url);
  const targetUrl = decodeProxyTargetUrl(reqUrl.pathname + reqUrl.search, [
    SCRAMJET_HTTP_PREFIX,
    "/scramjet/"
  ]);
  if (!targetUrl || isBlockedPrivateHost(targetUrl.hostname)) {
    return new Response("Invalid Scramjet target URL", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
  if (isWebSocketUpgrade(request)) {
    return forwardToExternalWebSocket(request, targetUrl.href, {
      Origin: targetUrl.origin
    });
  }
  const { sid, isNew } = getOrCreateSessionId(request);
  let cookieJar = await loadCookieJar(sid, env2);
  const upHeaders = new Headers();
  const fetchDest = request.headers.get("sec-fetch-dest") || "document";
  request.headers.forEach((val, key) => {
    const lower = key.toLowerCase();
    if (SKIP_REQUEST_HEADERS.has(lower) || lower.startsWith("cf-") || lower.startsWith("x-forwarded-") || lower.startsWith("x-vercel-")) {
      return;
    }
    upHeaders.set(key, val);
  });
  upHeaders.set(
    "User-Agent",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"
  );
  if (!upHeaders.has("accept")) {
    upHeaders.set(
      "Accept",
      fetchDest === "document" ? "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8" : "*/*"
    );
  }
  if (!upHeaders.has("accept-language")) {
    upHeaders.set("Accept-Language", "en-US,en;q=0.9");
  }
  upHeaders.set("Referer", `${targetUrl.origin}/`);
  if (request.method !== "GET" && request.method !== "HEAD") {
    upHeaders.set("Origin", targetUrl.origin);
  }
  const rawCookieStr = buildCookieHeaderForTarget(cookieJar, targetUrl);
  const cookieStr = enforceSafeSearchOffCookieString(targetUrl.hostname, rawCookieStr || "");
  if (cookieStr) {
    upHeaders.set("Cookie", cookieStr);
  } else if (targetUrl.hostname.includes("youtube.com") || targetUrl.hostname.includes("youtube-nocookie.com")) {
    upHeaders.set("Cookie", "PREF=f2=0&f6=400&f5=30000&tz=UTC&hl=en&gl=US");
  }
  try {
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const bodyBuf = hasBody ? await request.arrayBuffer() : void 0;
    const upRes = await fetch(targetUrl.href, {
      method: request.method,
      headers: upHeaders,
      body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : void 0,
      redirect: "manual",
      signal: AbortSignal.timeout(18e3)
    });
    const rawSetCookies = extractSetCookieList(upRes.headers);
    if (rawSetCookies.length > 0) {
      const updates = {};
      for (const sc of rawSetCookies) {
        const parsed = parseRawCookieToEntry(targetUrl, sc);
        if (parsed) updates[parsed[0]] = parsed[1];
      }
      if (Object.keys(updates).length > 0) {
        cookieJar = { ...cookieJar, ...updates };
        const persistPromise = persistCookies(sid, updates, env2);
        if (waitUntil) waitUntil(persistPromise);
        else await persistPromise;
      }
    }
    const outHeaders = new Headers();
    upRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower === "x-frame-options" || lower === "content-security-policy" || lower === "content-security-policy-report-only" || lower === "strict-transport-security" || lower === "cross-origin-embedder-policy" || lower === "cross-origin-opener-policy" || lower === "cross-origin-resource-policy" || lower === "alt-svc" || lower === "set-cookie" || lower === "transfer-encoding" || lower === "connection") {
        return;
      }
      if (lower === "location") {
        try {
          const nextAbs = new URL(val, targetUrl);
          if (nextAbs.protocol === "http:" || nextAbs.protocol === "https:") {
            outHeaders.set("Location", `${SCRAMJET_HTTP_PREFIX}${encodeURIComponent(nextAbs.href)}`);
            return;
          }
        } catch {
        }
      }
      outHeaders.set(key, val);
    });
    outHeaders.set("Access-Control-Allow-Origin", "*");
    outHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
    outHeaders.set("X-Frame-Options", "ALLOWALL");
    if (isNew) {
      outHeaders.append("Set-Cookie", `scramjet_sid=${encodeURIComponent(sid)}; Path=/; Max-Age=315360000; SameSite=Lax`);
    }
    if (REDIRECT_STATUSES.has(upRes.status) && outHeaders.has("location")) {
      return new Response(null, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders
      });
    }
    if (NULL_BODY_STATUSES.has(upRes.status)) {
      return new Response(null, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders
      });
    }
    const ct = (upRes.headers.get("content-type") || "").toLowerCase();
    const isHtml = ct.includes("text/html") || ct.includes("application/xhtml+xml");
    const isCss = ct.includes("text/css");
    const isJs = ct.includes("javascript") || ct.includes("ecmascript");
    const contentLen = Number(upRes.headers.get("content-length") || "0");
    const EDGE_REWRITE_MAX_BYTES = 2 * 1024 * 1024;
    if ((isHtml || isCss || isJs) && (!contentLen || contentLen <= EDGE_REWRITE_MAX_BYTES)) {
      outHeaders.delete("content-encoding");
      outHeaders.delete("content-length");
      let text = await upRes.text();
      if (text.length <= EDGE_REWRITE_MAX_BYTES) {
        if (isHtml) {
          text = rewriteHtml(text, targetUrl, {
            prefix: SCRAMJET_HTTP_PREFIX,
            cookieDump: dumpCookiesForHost(cookieJar, targetUrl)
          });
        } else if (isCss) {
          text = rewriteCss(text, targetUrl, SCRAMJET_HTTP_PREFIX);
        } else if (isJs) {
          text = rewriteJsWithEsmUrls(text, targetUrl, SCRAMJET_HTTP_PREFIX, false);
        }
      }
      return new Response(text, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders
      });
    }
    return new Response(upRes.body, {
      status: upRes.status,
      statusText: upRes.statusText,
      headers: outHeaders
    });
  } catch (err) {
    const safeMsg = String(err?.message || err || "Upstream connection failed").replace(/</g, "&lt;");
    return new Response(
      `<!DOCTYPE html><html><body style="background:#090d16;color:#f8fafc;font-family:system-ui;padding:32px;"><h2>Scramjet Proxy Error</h2><p>${safeMsg}</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;">Retry</button></body></html>`,
      {
        status: 502,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Access-Control-Allow-Origin": "*"
        }
      }
    );
  }
}
var SCRAMJET_HTTP_PREFIX, NULL_BODY_STATUSES, REDIRECT_STATUSES, edgeCookieMemory, SKIP_REQUEST_HEADERS;
var init_scramjetEdgeProxy = __esm({
  "worker/scramjetEdgeProxy.ts"() {
    init_modules_watch_stub();
    init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
    init_performance2();
    init_safeSearchOff();
    init_scramjetRewriter();
    init_wsProxy();
    SCRAMJET_HTTP_PREFIX = "/scramjet-http/";
    NULL_BODY_STATUSES = /* @__PURE__ */ new Set([101, 204, 205, 304]);
    REDIRECT_STATUSES = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
    edgeCookieMemory = /* @__PURE__ */ new Map();
    __name(isBlockedPrivateHost, "isBlockedPrivateHost");
    __name(getOrCreateSessionId, "getOrCreateSessionId");
    __name(loadCookieJar, "loadCookieJar");
    __name(persistCookies, "persistCookies");
    __name(parseRawCookieToEntry, "parseRawCookieToEntry");
    __name(extractSetCookieList, "extractSetCookieList");
    __name(buildCookieHeaderForTarget, "buildCookieHeaderForTarget");
    __name(dumpCookiesForHost, "dumpCookiesForHost");
    SKIP_REQUEST_HEADERS = /* @__PURE__ */ new Set([
      "host",
      "connection",
      "content-length",
      "origin",
      "referer",
      "cookie",
      "accept-encoding",
      "sec-fetch-site",
      "sec-fetch-mode",
      "sec-fetch-dest",
      "sec-fetch-user",
      "upgrade-insecure-requests",
      "youtube-restrict",
      "x-youtube-restrict",
      "sec-youtube-restrict"
    ]);
    __name(handleScramjetCookieEndpoint, "handleScramjetCookieEndpoint");
    __name(handleScramjetEdgeProxy, "handleScramjetEdgeProxy");
  }
});

// .wrangler/tmp/bundle-dd0Urs/middleware-loader.entry.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();

// .wrangler/tmp/bundle-dd0Urs/middleware-insertion-facade.js
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();

// worker/index.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();

// worker/signalingHub.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();

// worker/cfHubCore.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();
function mergeCookieRecordMap(base, incoming) {
  const out = {};
  if (base && typeof base === "object") {
    for (const [k, v] of Object.entries(base)) {
      if (v && typeof v === "object" && v.name) out[k] = v;
    }
  }
  if (incoming && typeof incoming === "object") {
    for (const [k, v] of Object.entries(incoming)) {
      if (!v || typeof v !== "object" || !v.name) continue;
      const prev = out[k];
      if (!prev || (v.updatedAt || 0) >= (prev.updatedAt || 0)) {
        out[k] = v;
      }
    }
  }
  return out;
}
__name(mergeCookieRecordMap, "mergeCookieRecordMap");
var DISCONNECT_GRACE_MS = 2e4;
var USER_TTL_MS = 3e5;
var MAX_WS_MESSAGE_BYTES = 16 * 1024 * 1024;
var HUB_STATE_KEY = "hub_state_v1";
var CfHubCore = class {
  constructor(stateOrStorage) {
    this.users = /* @__PURE__ */ new Map();
    this.messages = [];
    this.deletedIds = /* @__PURE__ */ new Set();
    this.sockets = /* @__PURE__ */ new Set();
    this.socketMeta = /* @__PURE__ */ new WeakMap();
    this.pendingSignals = /* @__PURE__ */ new Map();
    this.disconnectTimers = /* @__PURE__ */ new Map();
    this.disconnectDeadlines = /* @__PURE__ */ new Map();
    this.rhCookieBuckets = /* @__PURE__ */ new Map();
    this.hydrated = false;
    this.hydratePromise = null;
    this.dirty = false;
    this.channels = [
      { id: "text-general", name: "general", type: "text" },
      { id: "voice-general", name: "general", type: "voice" },
      { id: "video-general", name: "general", type: "video" }
    ];
    if (stateOrStorage && ("storage" in stateOrStorage || "acceptWebSocket" in stateOrStorage)) {
      this.doState = stateOrStorage;
      this.storage = this.doState.storage;
      this.useHibernation = typeof this.doState.acceptWebSocket === "function" && typeof this.doState.getWebSockets === "function";
    } else {
      this.storage = stateOrStorage;
      this.useHibernation = false;
    }
  }
  static {
    __name(this, "CfHubCore");
  }
  async hydrate() {
    if (this.hydrated) return;
    if (this.storage) {
      try {
        const saved = await this.storage.get(HUB_STATE_KEY);
        if (saved && typeof saved === "object") {
          if (saved.users && typeof saved.users === "object") {
            this.users = new Map(Object.entries(saved.users));
          }
          if (Array.isArray(saved.messages)) {
            this.messages = saved.messages.slice(-200);
          }
          if (Array.isArray(saved.deletedIds)) {
            this.deletedIds = new Set(saved.deletedIds.slice(-1e3));
          }
          if (saved.pendingSignals && typeof saved.pendingSignals === "object") {
            this.pendingSignals = new Map(Object.entries(saved.pendingSignals));
          }
          if (saved.disconnectDeadlines && typeof saved.disconnectDeadlines === "object") {
            this.disconnectDeadlines = new Map(
              Object.entries(saved.disconnectDeadlines).map(([k, v]) => [k, Number(v) || 0])
            );
          }
        }
      } catch (err) {
        console.error("[CfHubCore] Hydrate error:", err);
      }
    }
    this.hydrated = true;
  }
  async ensureHydrated() {
    if (this.hydrated) return;
    if (!this.hydratePromise) {
      this.hydratePromise = this.hydrate().finally(() => {
        this.hydratePromise = null;
      });
    }
    await this.hydratePromise;
  }
  async persistState() {
    if (!this.storage) return;
    const payload = {
      users: Object.fromEntries(this.users.entries()),
      messages: this.messages.slice(-200),
      deletedIds: Array.from(this.deletedIds).slice(-1e3),
      pendingSignals: Object.fromEntries(this.pendingSignals.entries()),
      disconnectDeadlines: Object.fromEntries(this.disconnectDeadlines.entries())
    };
    this.dirty = false;
    try {
      await this.storage.put(HUB_STATE_KEY, payload);
    } catch (err) {
      console.error("[CfHubCore] Persist error:", err);
    }
  }
  flushPersistAsync() {
    if (!this.storage || !this.dirty) return;
    const p = this.persistState();
    if (typeof this.doState?.waitUntil === "function") {
      this.doState.waitUntil(p);
    } else {
      void p;
    }
  }
  schedulePersist() {
    this.dirty = true;
    this.flushPersistAsync();
  }
  async syncNextAlarm() {
    if (!this.storage?.setAlarm) return;
    let earliest = null;
    for (const deadline of this.disconnectDeadlines.values()) {
      if (deadline > 0 && (earliest === null || deadline < earliest)) {
        earliest = deadline;
      }
    }
    try {
      if (earliest !== null) {
        await this.storage.setAlarm(Math.max(Date.now() + 250, earliest));
      } else if (typeof this.storage.deleteAlarm === "function") {
        await this.storage.deleteAlarm();
      }
    } catch {
    }
  }
  getAllSockets() {
    if (this.useHibernation && this.doState?.getWebSockets) {
      try {
        return this.doState.getWebSockets();
      } catch {
      }
    }
    return Array.from(this.sockets);
  }
  getAttachment(ws) {
    const cached = this.socketMeta.get(ws);
    if (cached) return cached;
    if (typeof ws?.deserializeAttachment === "function") {
      try {
        const data = ws.deserializeAttachment();
        if (data && typeof data === "object") {
          const restored = {
            boundUserId: typeof data.boundUserId === "string" ? data.boundUserId : null,
            room: typeof data.room === "string" ? data.room : "global",
            connectedAt: Number(data.connectedAt) || Date.now()
          };
          this.socketMeta.set(ws, restored);
          return restored;
        }
      } catch {
      }
    }
    const fallback = { boundUserId: null, room: "global", connectedAt: Date.now() };
    this.socketMeta.set(ws, fallback);
    return fallback;
  }
  setAttachment(ws, next) {
    this.socketMeta.set(ws, next);
    if (typeof ws?.serializeAttachment === "function") {
      try {
        ws.serializeAttachment(next);
      } catch {
      }
    }
  }
  getLiveSocketsForUser(userId) {
    if (!userId) return [];
    const matched = [];
    for (const sock of this.getAllSockets()) {
      const meta = this.getAttachment(sock);
      if (meta.boundUserId === userId) {
        matched.push(sock);
      }
    }
    return matched;
  }
  safeSocketSend(sock, data) {
    try {
      if (typeof sock?.readyState === "number" && sock.readyState !== 1) {
        return false;
      }
      sock.send(data);
      return true;
    } catch {
      this.sockets.delete(sock);
      return false;
    }
  }
  markDeleted(id) {
    if (!id) return;
    this.deletedIds.add(id);
    if (this.deletedIds.size > 1e3) {
      const oldest = this.deletedIds.values().next().value;
      if (oldest) this.deletedIds.delete(oldest);
    }
  }
  getUsers() {
    const now = Date.now();
    const activeUserIdsWithSockets = /* @__PURE__ */ new Set();
    for (const sock of this.getAllSockets()) {
      const uid = this.getAttachment(sock).boundUserId;
      if (uid) activeUserIdsWithSockets.add(uid);
    }
    const active = [];
    let removedAny = false;
    for (const [id, u] of this.users.entries()) {
      const hasLiveSocket = activeUserIdsWithSockets.has(id);
      if (hasLiveSocket || now - (u.updated_at || 0) < USER_TTL_MS) {
        active.push(u);
      } else {
        this.users.delete(id);
        removedAny = true;
      }
    }
    if (removedAny) this.schedulePersist();
    return active.sort((a, b) => {
      const nameA = (a.username || "").toLowerCase();
      const nameB = (b.username || "").toLowerCase();
      if (nameA !== nameB) return nameA.localeCompare(nameB);
      return (a.id || "").localeCompare(b.id || "");
    });
  }
  broadcast(payload) {
    const data = typeof payload === "string" ? payload : JSON.stringify(payload);
    for (const sock of this.getAllSockets()) {
      this.safeSocketSend(sock, data);
    }
  }
  broadcastUsers() {
    this.broadcast({
      type: "DB_SYNC",
      table: "users",
      data: this.getUsers(),
      timestamp: Date.now()
    });
  }
  sendToUserSockets(targetUserId, payload) {
    if (!targetUserId) return false;
    const targetSockets = this.getLiveSocketsForUser(targetUserId);
    if (targetSockets.length === 0) return false;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
    let delivered = false;
    for (const sock of targetSockets) {
      if (this.safeSocketSend(sock, raw)) {
        delivered = true;
      }
    }
    return delivered;
  }
  addPendingSignal(sig) {
    const list = this.pendingSignals.get(sig.targetUserId) || [];
    list.push(sig);
    if (list.length > 50) list.shift();
    this.pendingSignals.set(sig.targetUserId, list);
    this.schedulePersist();
  }
  popPendingSignals(userId) {
    const list = this.pendingSignals.get(userId) || [];
    if (list.length > 0) {
      this.pendingSignals.delete(userId);
      this.schedulePersist();
    }
    return list;
  }
  upsertUser(userInput) {
    const existing = this.users.get(userInput.id);
    const updated = {
      id: userInput.id,
      username: userInput.username || existing?.username || "Player",
      avatar_color: userInput.avatar_color || existing?.avatar_color || "#0066ff",
      avatar_url: userInput.avatar_url ?? existing?.avatar_url ?? "",
      current_channel: userInput.current_channel || existing?.current_channel || "text-general",
      is_speaking: userInput.is_speaking !== void 0 ? Boolean(userInput.is_speaking) : Boolean(existing?.is_speaking),
      is_muted: userInput.is_muted !== void 0 ? Boolean(userInput.is_muted) : Boolean(existing?.is_muted),
      is_deafened: userInput.is_deafened !== void 0 ? Boolean(userInput.is_deafened) : Boolean(existing?.is_deafened),
      has_video: userInput.has_video !== void 0 ? Boolean(userInput.has_video) : Boolean(existing?.has_video),
      is_screen_sharing: userInput.is_screen_sharing !== void 0 ? Boolean(userInput.is_screen_sharing) : Boolean(existing?.is_screen_sharing),
      is_hand_raised: userInput.is_hand_raised !== void 0 ? Boolean(userInput.is_hand_raised) : Boolean(existing?.is_hand_raised),
      activity: userInput.activity ?? existing?.activity ?? "",
      typing_channel: userInput.typing_channel ?? existing?.typing_channel,
      typing_at: userInput.typing_at ?? existing?.typing_at,
      updated_at: Date.now()
    };
    if (updated.current_channel === "text-general" || updated.current_channel === "offline") {
      updated.has_video = false;
      updated.is_screen_sharing = false;
      updated.is_speaking = false;
      updated.is_hand_raised = false;
    }
    if (userInput.is_screen_sharing) {
      for (const [uid, u] of this.users.entries()) {
        if (uid !== userInput.id && u.is_screen_sharing) {
          u.is_screen_sharing = false;
        }
      }
    }
    this.users.set(updated.id, updated);
    this.schedulePersist();
    return updated;
  }
  removeUserImmediate(userId) {
    const existing = this.users.get(userId);
    const oldChannel = existing?.current_channel;
    const removedDeadline = this.disconnectDeadlines.delete(userId);
    const removedUser = this.users.delete(userId);
    if (removedDeadline || removedUser) {
      this.schedulePersist();
    }
    this.broadcastUsers();
    if (oldChannel === "voice-general" || oldChannel === "video-general") {
      this.broadcast({
        type: "USER_LEFT_MEDIA",
        userId,
        channel: oldChannel,
        timestamp: Date.now()
      });
    }
  }
  async handleRequest(request) {
    await this.ensureHydrated();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "");
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader && upgradeHeader.toLowerCase() === "websocket") {
      return this.handleWebSocket(request);
    }
    if (pathname === "/ws-db" && request.method !== "OPTIONS") {
      return new Response("Expected WebSocket Upgrade", {
        status: 426,
        headers: {
          Upgrade: "websocket",
          "Access-Control-Allow-Origin": "*"
        }
      });
    }
    return this.handleHttpRequest(request);
  }
  handleWebSocket(request) {
    const WebSocketPairCtor = globalThis.WebSocketPair;
    if (!WebSocketPairCtor) {
      return new Response("WebSocketPair not available in this runtime", { status: 501 });
    }
    const reqUrl = new URL(request.url);
    const room = (reqUrl.searchParams.get("room") || request.headers.get("x-room-id") || "global").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "global";
    const pair = new WebSocketPairCtor();
    const [client, server] = [pair[0], pair[1]];
    const attachment = {
      boundUserId: null,
      room,
      connectedAt: Date.now()
    };
    if (this.useHibernation && this.doState?.acceptWebSocket) {
      this.doState.acceptWebSocket(server, [`room:${room}`]);
      this.setAttachment(server, attachment);
    } else {
      server.accept();
      this.sockets.add(server);
      this.setAttachment(server, attachment);
      server.addEventListener("message", (event) => {
        void this.handleWebSocketMessage(server, event.data);
      });
      const onCloseOrError = /* @__PURE__ */ __name(() => {
        void this.handleWebSocketClose(server);
      }, "onCloseOrError");
      server.addEventListener("close", onCloseOrError);
      server.addEventListener("error", onCloseOrError);
    }
    this.safeSocketSend(
      server,
      JSON.stringify({
        type: "DB_INIT",
        room,
        hibernation: this.useHibernation,
        tables: {
          users: this.getUsers(),
          messages: this.messages.filter((m) => !this.deletedIds.has(m.id)),
          channels: this.channels,
          deletedIds: Array.from(this.deletedIds).slice(-200)
        }
      })
    );
    const headers = {};
    const requestedProto = request.headers.get("Sec-WebSocket-Protocol");
    if (requestedProto) {
      const firstProto = requestedProto.split(",")[0]?.trim();
      if (firstProto) headers["Sec-WebSocket-Protocol"] = firstProto;
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers
    });
  }
  async handleWebSocketMessage(ws, rawData) {
    await this.ensureHydrated();
    const byteLen = typeof rawData === "string" ? rawData.length : rawData instanceof ArrayBuffer ? rawData.byteLength : rawData?.byteLength || 0;
    if (byteLen > MAX_WS_MESSAGE_BYTES) {
      try {
        ws.close(1009, "Message exceeds 16 MiB limit");
      } catch {
      }
      await this.handleWebSocketClose(ws, 1009, "Message too big");
      return;
    }
    const text = typeof rawData === "string" ? rawData : new TextDecoder().decode(
      rawData instanceof ArrayBuffer ? new Uint8Array(rawData) : new Uint8Array(rawData.buffer, rawData.byteOffset, rawData.byteLength)
    );
    if (!text) return;
    const trimmed = text.trim();
    if (trimmed === "PING" || trimmed === "ping") {
      this.safeSocketSend(ws, "PONG");
      return;
    }
    if (trimmed === "PONG" || trimmed === "pong") return;
    try {
      const msg = JSON.parse(trimmed);
      if (!msg || typeof msg !== "object") return;
      const meta = this.getAttachment(ws);
      let boundUserId = meta.boundUserId;
      if (boundUserId) {
        const u = this.users.get(boundUserId);
        if (u) u.updated_at = Date.now();
      }
      switch (msg.type) {
        case "PING":
        case "KEEPALIVE": {
          this.safeSocketSend(ws, JSON.stringify({ type: "PONG", timestamp: Date.now() }));
          break;
        }
        case "PONG":
          break;
        case "GET_USERS": {
          this.safeSocketSend(
            ws,
            JSON.stringify({
              type: "DB_SYNC",
              table: "users",
              data: this.getUsers(),
              timestamp: Date.now()
            })
          );
          break;
        }
        case "REGISTER_USER": {
          if (msg.user && typeof msg.user.id === "string") {
            const uId = msg.user.id;
            const prevBoundId = boundUserId;
            const replacedId = typeof msg.replacesUserId === "string" && msg.replacesUserId && msg.replacesUserId !== uId ? msg.replacesUserId : prevBoundId && prevBoundId !== uId ? prevBoundId : void 0;
            if (replacedId) {
              const staleTimer = this.disconnectTimers.get(replacedId);
              if (staleTimer) {
                clearTimeout(staleTimer);
                this.disconnectTimers.delete(replacedId);
              }
              this.disconnectDeadlines.delete(replacedId);
              this.setAttachment(ws, { ...meta, boundUserId: uId });
              const remainingForReplaced = this.getLiveSocketsForUser(replacedId);
              if (remainingForReplaced.length === 0 || replacedId === msg.replacesUserId) {
                const staleUser = this.users.get(replacedId);
                const staleChannel = staleUser?.current_channel;
                this.users.delete(replacedId);
                if (staleChannel === "voice-general" || staleChannel === "video-general") {
                  this.broadcast({
                    type: "USER_LEFT_MEDIA",
                    userId: replacedId,
                    channel: staleChannel,
                    timestamp: Date.now()
                  });
                }
              }
            } else {
              this.setAttachment(ws, { ...meta, boundUserId: uId });
            }
            boundUserId = uId;
            const pendingTimer = this.disconnectTimers.get(uId);
            if (pendingTimer) {
              clearTimeout(pendingTimer);
              this.disconnectTimers.delete(uId);
            }
            if (this.disconnectDeadlines.delete(uId)) {
              await this.syncNextAlarm();
            }
            const userObj = this.upsertUser({ ...msg.user, id: uId });
            this.broadcastUsers();
            if (userObj.current_channel === "voice-general" || userObj.current_channel === "video-general") {
              this.broadcast({
                type: "USER_JOINED_MEDIA",
                userId: uId,
                channel: userObj.current_channel,
                timestamp: Date.now()
              });
            }
            const queued = this.popPendingSignals(uId);
            for (const sig of queued) {
              this.safeSocketSend(ws, JSON.stringify(sig));
            }
            await this.persistState();
          }
          break;
        }
        case "SQL_INSERT": {
          if (msg.table === "messages" && msg.row) {
            const row = msg.row;
            const msgId = row.id || "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
            if (this.deletedIds.has(msgId)) break;
            const newMsg = {
              id: msgId,
              channel_id: row.channel_id || "text-general",
              sender_id: row.sender_id || boundUserId || "anon",
              sender_name: row.sender_name || "Player",
              avatar_color: row.avatar_color || "#0066ff",
              sender_avatar_url: row.sender_avatar_url || "",
              content: row.content || "",
              attachment_url: row.attachment_url,
              attachment_type: row.attachment_type,
              attachment_name: row.attachment_name,
              timestamp: row.timestamp || "Today at " + (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              created_at: Number(row.created_at) || Date.now()
            };
            if (!this.messages.some((m) => m.id === newMsg.id)) {
              this.messages.push(newMsg);
              if (this.messages.length > 200) this.messages.shift();
              this.schedulePersist();
            }
            this.broadcast({
              type: "DB_SYNC",
              table: "messages",
              data: [newMsg],
              timestamp: Date.now()
            });
          }
          break;
        }
        case "SQL_UPDATE": {
          if (msg.table === "users" && msg.id) {
            const existing = this.users.get(msg.id);
            const oldChannel = existing?.current_channel || "text-general";
            const updated = this.upsertUser({
              ...existing || {},
              ...msg.set || {},
              id: msg.id
            });
            this.broadcastUsers();
            if (msg.set?.current_channel !== void 0 && msg.set.current_channel !== oldChannel) {
              if (msg.set.current_channel === "voice-general" || msg.set.current_channel === "video-general") {
                this.broadcast({
                  type: "USER_JOINED_MEDIA",
                  userId: msg.id,
                  channel: msg.set.current_channel,
                  timestamp: Date.now()
                });
              }
              if (oldChannel === "voice-general" || oldChannel === "video-general") {
                this.broadcast({
                  type: "USER_LEFT_MEDIA",
                  userId: msg.id,
                  channel: oldChannel,
                  timestamp: Date.now()
                });
              }
            }
            if (msg.set?.has_video !== void 0 || msg.set?.is_muted !== void 0 || msg.set?.is_screen_sharing !== void 0 || msg.set?.is_hand_raised !== void 0) {
              this.broadcast({
                type: "USER_MEDIA_UPDATE",
                userId: msg.id,
                channel: updated.current_channel,
                timestamp: Date.now()
              });
            }
          }
          break;
        }
        case "SQL_DELETE": {
          if (msg.table === "messages" && msg.id) {
            this.markDeleted(msg.id);
            const idx = this.messages.findIndex((m) => m.id === msg.id);
            if (idx >= 0) this.messages.splice(idx, 1);
            this.schedulePersist();
            this.broadcast({ type: "SQL_DELETE", table: "messages", id: msg.id });
          }
          break;
        }
        case "SQL_DELETE_CHANNEL": {
          if (msg.channel_id) {
            this.messages.forEach((m) => {
              if (m.channel_id === msg.channel_id) this.markDeleted(m.id);
            });
            this.messages = this.messages.filter((m) => m.channel_id !== msg.channel_id);
            this.schedulePersist();
            this.broadcast({
              type: "SQL_DELETE_CHANNEL",
              table: "messages",
              channel_id: msg.channel_id
            });
          }
          break;
        }
        case "SQL_DELETE_ALL": {
          this.messages = [];
          this.deletedIds.clear();
          this.schedulePersist();
          this.broadcast({ type: "DB_CLEAR_MESSAGES" });
          break;
        }
        case "RTC_SIGNAL": {
          if (msg.targetUserId && msg.targetUserId !== (msg.fromUserId || boundUserId)) {
            const signalPayload = {
              type: "RTC_SIGNAL",
              fromUserId: msg.fromUserId || boundUserId || "anon",
              targetUserId: msg.targetUserId,
              signal: msg.signal,
              sigId: msg.sigId,
              timestamp: Date.now()
            };
            const delivered = this.sendToUserSockets(msg.targetUserId, signalPayload);
            if (!delivered) {
              this.addPendingSignal({
                id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                fromUserId: signalPayload.fromUserId,
                targetUserId: msg.targetUserId,
                type: "RTC_SIGNAL",
                signal: msg.signal,
                sigId: msg.sigId,
                timestamp: Date.now()
              });
            }
          }
          break;
        }
        case "USER_CALL": {
          if (msg.targetUserId) {
            this.sendToUserSockets(msg.targetUserId, {
              type: "USER_CALL",
              fromUserId: msg.fromUserId || boundUserId,
              fromUserName: msg.fromUserName,
              callType: msg.callType
            });
          }
          break;
        }
        case "USER_OFFLINE":
        case "USER_DISCONNECT": {
          const uId = msg.userId || boundUserId;
          if (uId) {
            const timer = this.disconnectTimers.get(uId);
            if (timer) {
              clearTimeout(timer);
              this.disconnectTimers.delete(uId);
            }
            if (uId === boundUserId) {
              this.setAttachment(ws, { ...meta, boundUserId: null });
            }
            this.removeUserImmediate(uId);
            await this.syncNextAlarm();
          }
          break;
        }
        default:
          break;
      }
    } catch (err) {
      console.error("[Cloudflare WS] Message error:", err);
    }
  }
  async handleWebSocketClose(ws, _code, _reason) {
    await this.ensureHydrated();
    const meta = this.getAttachment(ws);
    const boundUserId = meta.boundUserId;
    this.sockets.delete(ws);
    if (boundUserId) {
      this.setAttachment(ws, { ...meta, boundUserId: null });
    }
    try {
      ws.close?.();
    } catch {
    }
    if (boundUserId) {
      const remaining = this.getLiveSocketsForUser(boundUserId).filter((s) => s !== ws);
      if (remaining.length === 0) {
        if (this.storage?.setAlarm) {
          this.disconnectDeadlines.set(boundUserId, Date.now() + DISCONNECT_GRACE_MS);
          await this.persistState();
          await this.syncNextAlarm();
        } else {
          const timer = setTimeout(() => {
            this.disconnectTimers.delete(boundUserId);
            if (this.getLiveSocketsForUser(boundUserId).length > 0) return;
            this.removeUserImmediate(boundUserId);
          }, DISCONNECT_GRACE_MS);
          this.disconnectTimers.set(boundUserId, timer);
        }
      }
    }
  }
  async handleAlarm() {
    await this.ensureHydrated();
    const now = Date.now();
    let changed = false;
    for (const [uId, deadline] of Array.from(this.disconnectDeadlines.entries())) {
      if (now >= deadline) {
        this.disconnectDeadlines.delete(uId);
        changed = true;
        if (this.getLiveSocketsForUser(uId).length === 0) {
          this.removeUserImmediate(uId);
        }
      }
    }
    if (changed) {
      await this.persistState();
      await this.syncNextAlarm();
    }
  }
  async handleHttpRequest(request) {
    await this.ensureHydrated();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "");
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Cache-Control": "no-store"
    };
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    const json = /* @__PURE__ */ __name((body, status = 200) => new Response(JSON.stringify(body), { status, headers }), "json");
    try {
      if (request.method === "GET" && pathname === "/api/watch-history") {
        const userId = url.searchParams.get("userId") || "guest";
        const stored = this.storage ? await this.storage.get(`watch_history:${userId}`) : void 0;
        return json(stored || { items: [], removedIds: {}, updatedAt: 0 });
      }
      if (request.method === "POST" && pathname === "/api/watch-history") {
        const body = await request.json().catch(() => ({}));
        const { userId, items, removedIds, updatedAt } = body || {};
        if (!userId || typeof userId !== "string") {
          return json({ error: "Missing userId" }, 400);
        }
        const storageKey = `watch_history:${userId}`;
        const existing = this.storage ? await this.storage.get(storageKey) : void 0;
        const nextTs = typeof updatedAt === "number" && Number.isFinite(updatedAt) ? updatedAt : Date.now();
        if (existing && typeof existing.updatedAt === "number" && existing.updatedAt > nextTs) {
          return json({ success: true, ...existing });
        }
        const cleanItems = Array.isArray(items) ? items.slice(0, 40) : [];
        const cleanRemoved = removedIds && typeof removedIds === "object" ? removedIds : {};
        const updated = {
          items: cleanItems,
          removedIds: cleanRemoved,
          updatedAt: nextTs
        };
        if (this.storage) {
          await this.storage.put(storageKey, updated);
        }
        return json({ success: true, ...updated });
      }
      if (request.method === "GET" && pathname === "/api/ws-db/snapshot") {
        return json({
          success: true,
          users: this.getUsers(),
          channels: this.channels,
          hibernation: this.useHibernation,
          socketCount: this.getAllSockets().length,
          timestamp: Date.now()
        });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/register") {
        const body = await request.json().catch(() => ({}));
        const user = body?.user;
        if (!user || !user.id) return json({ error: "Missing user object or user.id" }, 400);
        const replacesUserId = typeof body?.replacesUserId === "string" ? body.replacesUserId : "";
        if (replacesUserId && replacesUserId !== user.id) {
          this.users.delete(replacesUserId);
          this.disconnectDeadlines.delete(replacesUserId);
        }
        this.disconnectDeadlines.delete(user.id);
        const userObj = this.upsertUser(user);
        this.broadcastUsers();
        return json({ success: true, user: userObj, users: this.getUsers() });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/update-user") {
        const body = await request.json().catch(() => ({}));
        const { id, set } = body || {};
        if (!id || !set) return json({ error: "Missing id or set parameters" }, 400);
        const existing = this.users.get(id);
        const oldChannel = existing?.current_channel || "text-general";
        const updated = this.upsertUser({ ...existing || {}, ...set, id });
        this.broadcastUsers();
        if (set.current_channel !== void 0 && set.current_channel !== oldChannel) {
          if (set.current_channel === "voice-general" || set.current_channel === "video-general") {
            this.broadcast({
              type: "USER_JOINED_MEDIA",
              userId: id,
              channel: set.current_channel,
              timestamp: Date.now()
            });
          }
          if (oldChannel === "voice-general" || oldChannel === "video-general") {
            this.broadcast({
              type: "USER_LEFT_MEDIA",
              userId: id,
              channel: oldChannel,
              timestamp: Date.now()
            });
          }
        }
        return json({ success: true, user: updated, users: this.getUsers() });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/leave") {
        const body = await request.json().catch(() => ({}));
        if (body?.id) {
          this.removeUserImmediate(body.id);
        }
        return json({ success: true });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/message") {
        const body = await request.json().catch(() => ({}));
        const row = body?.row;
        if (!row || !row.id) return json({ error: "Missing message row" }, 400);
        if (this.deletedIds.has(row.id)) return json({ success: true, deleted: true });
        const newMsg = {
          id: row.id,
          channel_id: row.channel_id || "text-general",
          sender_id: row.sender_id || "anon",
          sender_name: row.sender_name || "Player",
          avatar_color: row.avatar_color || "#0066ff",
          sender_avatar_url: row.sender_avatar_url || "",
          content: row.content || "",
          attachment_url: row.attachment_url,
          attachment_type: row.attachment_type,
          attachment_name: row.attachment_name,
          timestamp: row.timestamp || "Today at " + (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          created_at: Number(row.created_at) || Date.now()
        };
        if (!this.messages.some((m) => m.id === newMsg.id)) {
          this.messages.push(newMsg);
          if (this.messages.length > 200) this.messages.shift();
          this.schedulePersist();
        }
        this.broadcast({
          type: "DB_SYNC",
          table: "messages",
          data: [newMsg],
          timestamp: Date.now()
        });
        return json({ success: true, message: newMsg });
      }
      if (request.method === "DELETE" && pathname.startsWith("/api/ws-db/message/")) {
        const messageId = decodeURIComponent(pathname.slice("/api/ws-db/message/".length));
        if (messageId) {
          this.markDeleted(messageId);
          const idx = this.messages.findIndex((m) => m.id === messageId);
          if (idx >= 0) this.messages.splice(idx, 1);
          this.schedulePersist();
          this.broadcast({ type: "SQL_DELETE", table: "messages", id: messageId });
        }
        return json({ success: true });
      }
      if (request.method === "DELETE" && pathname.startsWith("/api/ws-db/channel-messages/")) {
        const channelId = decodeURIComponent(pathname.slice("/api/ws-db/channel-messages/".length));
        if (channelId) {
          this.messages.forEach((m) => {
            if (m.channel_id === channelId) this.markDeleted(m.id);
          });
          this.messages = this.messages.filter((m) => m.channel_id !== channelId);
          this.schedulePersist();
          this.broadcast({ type: "SQL_DELETE_CHANNEL", table: "messages", channel_id: channelId });
        }
        return json({ success: true });
      }
      if (request.method === "DELETE" && pathname === "/api/ws-db/messages/all") {
        this.messages = [];
        this.deletedIds.clear();
        this.schedulePersist();
        this.broadcast({ type: "DB_CLEAR_MESSAGES" });
        return json({ success: true });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/signal") {
        const body = await request.json().catch(() => ({}));
        const { fromUserId, targetUserId, signal, sigId } = body || {};
        if (!targetUserId || targetUserId === fromUserId) {
          return json({ error: "Invalid targetUserId" }, 400);
        }
        const payload = {
          type: "RTC_SIGNAL",
          fromUserId,
          targetUserId,
          signal,
          sigId,
          timestamp: Date.now()
        };
        const delivered = this.sendToUserSockets(targetUserId, payload);
        if (!delivered) {
          this.addPendingSignal({
            id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            fromUserId,
            targetUserId,
            type: "RTC_SIGNAL",
            signal,
            sigId,
            timestamp: Date.now()
          });
        }
        return json({ success: true });
      }
      if (request.method === "GET" && pathname.startsWith("/api/ws-db/signals/")) {
        const userId = decodeURIComponent(pathname.slice("/api/ws-db/signals/".length));
        const signals = userId ? this.popPendingSignals(userId) : [];
        return json({ success: true, signals });
      }
      if (request.method === "GET" && pathname === "/api/ws-db/rh-cookies") {
        const bucketKey = (url.searchParams.get("key") || "default").trim() || "default";
        let bucket = this.rhCookieBuckets.get(bucketKey);
        if (!bucket && this.storage) {
          try {
            const persisted = await this.storage.get(
              `rh_cookies:${bucketKey}`
            );
            if (persisted && typeof persisted === "object" && persisted.cookies) {
              bucket = persisted;
              this.rhCookieBuckets.set(bucketKey, persisted);
            }
          } catch {
          }
        }
        return json({
          success: true,
          cookies: bucket?.cookies || {},
          updatedAt: bucket?.updatedAt || 0
        });
      }
      if (request.method === "POST" && pathname === "/api/ws-db/rh-cookies") {
        const body = await request.json().catch(() => ({}));
        const bucketKey = String(body?.key || "default").trim() || "default";
        const incoming = body?.cookies;
        if (!incoming || typeof incoming !== "object") {
          return json({ error: "Missing cookies map" }, 400);
        }
        let existing = this.rhCookieBuckets.get(bucketKey);
        if (!existing && this.storage) {
          try {
            existing = await this.storage.get(
              `rh_cookies:${bucketKey}`
            );
          } catch {
          }
        }
        const merged = mergeCookieRecordMap(existing?.cookies, incoming);
        const next = { cookies: merged, updatedAt: Date.now() };
        this.rhCookieBuckets.set(bucketKey, next);
        if (this.storage) {
          try {
            await this.storage.put(`rh_cookies:${bucketKey}`, next);
          } catch {
          }
        }
        return json({ success: true, cookies: next.cookies, updatedAt: next.updatedAt });
      }
      return json({ error: `Unknown ws-db endpoint: ${request.method} ${pathname}` }, 404);
    } catch (err) {
      return json({ error: err?.message || "ws-db internal error" }, 500);
    }
  }
};

// worker/signalingHub.ts
var SignalingHub = class {
  static {
    __name(this, "SignalingHub");
  }
  constructor(ctx, env2) {
    this.ctx = ctx;
    this.env = env2;
    this.hub = new CfHubCore(ctx);
    const reqRespCtor = globalThis.WebSocketRequestResponsePair;
    if (reqRespCtor && typeof this.ctx?.setWebSocketAutoResponse === "function") {
      try {
        this.ctx.setWebSocketAutoResponse(new reqRespCtor('{"type":"PING"}', '{"type":"PONG"}'));
      } catch {
      }
    }
    if (typeof this.ctx?.blockConcurrencyWhile === "function") {
      void this.ctx.blockConcurrencyWhile(async () => {
        await this.hub.hydrate();
      });
    }
  }
  async fetch(request) {
    await this.hub.ensureHydrated();
    return this.hub.handleRequest(request);
  }
  async webSocketMessage(ws, message) {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketMessage(ws, message);
  }
  async webSocketClose(ws, code, reason, _wasClean) {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketClose(ws, code, reason);
  }
  async webSocketError(ws, _error) {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketClose(ws, 1011, "WebSocket error");
  }
  async alarm() {
    await this.hub.ensureHydrated();
    await this.hub.handleAlarm();
  }
};

// worker/index.ts
init_wsProxy();
var NULL_BODY_STATUSES2 = /* @__PURE__ */ new Set([101, 204, 205, 304]);
var routes = [
  {
    pattern: /^\/api\/health\/?$/,
    handler: /* @__PURE__ */ __name(async () => (await Promise.resolve().then(() => (init_health(), health_exports))).onRequest(), "handler")
  },
  {
    pattern: /^\/__\/auth(?:\/.*)?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_firebaseAuthProxy(), firebaseAuthProxy_exports))).proxyFirebaseAuthRequest(request), "handler")
  },
  {
    pattern: /^\/__\/firebase(?:\/.*)?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_firebaseAuthProxy(), firebaseAuthProxy_exports))).proxyFirebaseAuthRequest(request), "handler")
  },
  {
    pattern: /^\/(?:api\/dictionary|api\/cloudflare-bulldozer[^/]*)\/?$/,
    handler: /* @__PURE__ */ __name(async () => new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    }), "handler")
  },
  {
    pattern: /^\/api\/raw\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_filename(), filename_exports))).onRequest({ request, params: { filename: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/ugs\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path(), path_exports))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/ckv\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path2(), path_exports2))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/cover\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path3(), path_exports3))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/upload(?:\/(.+))?\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_upload(), upload_exports))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/proxy-stream\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_proxy_stream(), proxy_stream_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/proxy-image\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_proxy_image(), proxy_image_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/providers\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_providers(), providers_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/stream-events\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path4(), path_exports4))).onRequest({
      request,
      params: { path: params.filename }
    }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/stream\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path5(), path_exports5))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/subtitles\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path6(), path_exports6))).onRequest({ request, params: { path: params.filename } }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/caption\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_caption(), caption_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/movie-server\/proxy\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_proxy(), proxy_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/music\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2, params }) => (await Promise.resolve().then(() => (init_path7(), path_exports7))).onRequest({
      request,
      env: env2,
      params: { path: params.filename }
    }), "handler")
  },
  {
    pattern: /^\/api\/esrb\/image\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_image(), image_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/esrb\/ratings\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_ratings(), ratings_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/webrtc\/ice-servers\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_ice_servers(), ice_servers_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/epg\/now-next\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_now_next(), now_next_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/scramjet-http-fallback\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_scramjet_http_fallback(), scramjet_http_fallback_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/ai\/models\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_models(), models_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/ai\/assistant\/vision\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_vision(), vision_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/ai\/assistant\/file\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_vision(), vision_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/ai\/assistant\/stream\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_stream(), stream_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/ai\/assistant\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_assistant(), assistant_exports))).onRequest({ request, env: env2 }), "handler")
  },
  {
    pattern: /^\/api\/yt-browse\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_yt_browse(), yt_browse_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/yt-stream\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, env: env2 }) => (await Promise.resolve().then(() => (init_yt_stream(), yt_stream_exports))).onRequest({ request, env: env2, params: {} }), "handler")
  },
  {
    pattern: /^\/api\/yt-bg-init\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_yt_bg_init(), yt_bg_init_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/yt-bg-token\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request }) => (await Promise.resolve().then(() => (init_yt_bg_token(), yt_bg_token_exports))).onRequest({ request }), "handler")
  },
  {
    pattern: /^\/api\/yt-innertube\/(.+)\/?$/,
    handler: /* @__PURE__ */ __name(async ({ request, params }) => (await Promise.resolve().then(() => (init_path8(), path_exports8))).onRequest({
      request,
      params: { path: params.filename }
    }), "handler")
  },
  {
    pattern: /^\/api\/yt-po-cache\/?$/,
    handler: /* @__PURE__ */ __name(async () => new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    }), "handler")
  }
];
var worker_default = {
  async fetch(request, env2, ctx) {
    try {
      const url = new URL(request.url);
      const reqPath = url.pathname || "";
      const waitUntil = ctx?.waitUntil ? ctx.waitUntil.bind(ctx) : void 0;
      if (reqPath === "/ws-db" || reqPath === "/ws-db/" || reqPath.startsWith("/api/ws-db/") || reqPath === "/api/watch-history" || reqPath === "/api/watch-history/") {
        if ((reqPath === "/ws-db" || reqPath === "/ws-db/") && request.method !== "OPTIONS" && !isWebSocketUpgrade(request)) {
          return new Response("Expected WebSocket Upgrade", {
            status: 426,
            headers: {
              Upgrade: "websocket",
              "Access-Control-Allow-Origin": "*"
            }
          });
        }
        if (!env2?.SIGNALING_HUB) {
          return new Response(JSON.stringify({ error: "SIGNALING_HUB binding unavailable" }), {
            status: 503,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
          });
        }
        const roomName = resolveRoomName(request);
        const hub = env2.SIGNALING_HUB.get(env2.SIGNALING_HUB.idFromName(roomName));
        return hub.fetch(request);
      }
      if (reqPath === "/wisp" || reqPath === "/wisp/" || reqPath.startsWith("/wisp/")) {
        const { handleWispRequest: handleWispRequest2 } = await Promise.resolve().then(() => (init_wispServer(), wispServer_exports));
        return handleWispRequest2(request, env2);
      }
      if (reqPath === "/__scramjet_cookie") {
        const { handleScramjetCookieEndpoint: handleScramjetCookieEndpoint2 } = await Promise.resolve().then(() => (init_scramjetEdgeProxy(), scramjetEdgeProxy_exports));
        return handleScramjetCookieEndpoint2(request, env2);
      }
      if (reqPath.startsWith("/scramjet-http/")) {
        const { handleScramjetEdgeProxy: handleScramjetEdgeProxy2 } = await Promise.resolve().then(() => (init_scramjetEdgeProxy(), scramjetEdgeProxy_exports));
        return handleScramjetEdgeProxy2(request, env2, waitUntil);
      }
      const apiOrigin = env2?.API_ORIGIN;
      if (apiOrigin && reqPath.startsWith("/api/movie-server/")) {
        const target = `${apiOrigin.replace(/\/+$/, "")}${reqPath}${url.search}`;
        const fwdHeaders = new Headers(request.headers);
        fwdHeaders.delete("host");
        const init = { method: request.method, headers: fwdHeaders, redirect: "manual" };
        if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
        try {
          const upstream = await fetch(target, init);
          const headers = new Headers(upstream.headers);
          headers.set("Access-Control-Allow-Origin", "*");
          headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
          return new Response(NULL_BODY_STATUSES2.has(upstream.status) ? null : upstream.body, {
            status: upstream.status,
            statusText: upstream.statusText,
            headers
          });
        } catch {
        }
      }
      for (const { pattern, handler } of routes) {
        const match = reqPath.match(pattern);
        if (!match) continue;
        if (request.method === "OPTIONS") {
          return new Response(null, {
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
              "Access-Control-Allow-Headers": "*",
              "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
            }
          });
        }
        const params = match[1] ? { filename: decodeURIComponent(match[1]) } : {};
        const response = await handler({ request, env: env2, params });
        if (response.status === 101) return response;
        const headers = new Headers(response.headers);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
        if (!reqPath.startsWith("/__/auth/") && !reqPath.startsWith("/__/firebase/")) {
          headers.set("X-Frame-Options", "ALLOWALL");
        }
        return new Response(NULL_BODY_STATUSES2.has(response.status) ? null : response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }
      if (reqPath.startsWith("/api/")) {
        return new Response(JSON.stringify({ error: `API route ${request.method} ${reqPath} not found` }), {
          status: 404,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
          }
        });
      }
      if (reqPath.startsWith("/scramjet/") && reqPath.length > "/scramjet/".length) {
        const rest = reqPath.slice("/scramjet/".length);
        return Response.redirect(`${url.origin}/scramjet-http/${rest}${url.search}`, 307);
      }
      const isInternalStatic = reqPath.startsWith("/scramjet/") || reqPath.startsWith("/scram/") || reqPath.startsWith("/controller/") || reqPath.startsWith("/utils/") || reqPath.startsWith("/wisp") || reqPath.startsWith("/proxy-transports/") || reqPath.startsWith("/libcurl/") || reqPath === "/sw.js" || reqPath === "/scramjet.sw.js" || reqPath.startsWith("/assets/") || reqPath.startsWith("/embed/") || reqPath.startsWith("/__/auth/") || reqPath.startsWith("/__/firebase/") || reqPath.startsWith("/api/dictionary") || reqPath.startsWith("/api/cloudflare-bulldozer") || reqPath === "/favicon.ico" || reqPath === "/manifest.webmanifest" || reqPath === "/apple-touch-icon.png" || url.searchParams.has("frosthub_auth_bridge") || url.searchParams.has("authType") || url.searchParams.has("apiKey");
      if (!isInternalStatic) {
        const referer = request.headers.get("referer") || "";
        const matchedPrefix = referer.includes("/scramjet-http/") ? "/scramjet-http/" : referer.includes("/scramjet/") ? "/scramjet/" : "";
        if (matchedPrefix) {
          try {
            const refUrl = new URL(referer);
            const encoded = refUrl.pathname.slice(refUrl.pathname.indexOf(matchedPrefix) + matchedPrefix.length);
            const decodedUpstream = decodeURIComponent(encoded);
            if (/^https?:\/\//i.test(decodedUpstream)) {
              const base = new URL(decodedUpstream);
              const resolved = new URL(reqPath + url.search, base.origin);
              return Response.redirect(`${url.origin}/scramjet-http/${encodeURIComponent(resolved.href)}`, 307);
            }
          } catch {
          }
        }
      }
      if (!env2?.ASSETS?.fetch) {
        return new Response("Assets binding unavailable", { status: 404 });
      }
      const assetRes = await env2.ASSETS.fetch(request);
      if (assetRes.status === 101) return assetRes;
      const assetHeaders = new Headers(assetRes.headers);
      if (reqPath === "/sw.js" || reqPath === "/scramjet.sw.js" || reqPath === "/scramjet/scramjet.sw.js") {
        assetHeaders.set("Service-Worker-Allowed", "/");
        assetHeaders.set("Content-Type", "application/javascript; charset=utf-8");
        assetHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
      } else if (reqPath.endsWith(".wasm")) {
        assetHeaders.set("Content-Type", "application/wasm");
        assetHeaders.set("Cache-Control", "public, max-age=604800");
      } else if (reqPath.startsWith("/assets/") && !reqPath.startsWith("/assets/cloaks/")) {
        assetHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
      } else if (reqPath.startsWith("/scram/") || reqPath.startsWith("/controller/") || reqPath.startsWith("/utils/") || reqPath.startsWith("/proxy-transports/") || reqPath.startsWith("/libcurl/")) {
        assetHeaders.set("Cache-Control", "public, max-age=604800");
      } else if (reqPath === "/esrb-cache.json" || reqPath === "/epg-cache.json") {
        assetHeaders.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      } else if (/\.(png|svg|ico|webp|woff2)$/i.test(reqPath)) {
        assetHeaders.set("Cache-Control", "public, max-age=604800");
      } else if (reqPath === "/" || reqPath === "/index.html") {
        assetHeaders.set("Cache-Control", "public, max-age=0, must-revalidate");
      }
      if (!assetHeaders.has("Access-Control-Allow-Origin")) {
        assetHeaders.set("Access-Control-Allow-Origin", "*");
      }
      if (!assetHeaders.has("Cross-Origin-Resource-Policy")) {
        assetHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
      }
      assetHeaders.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
      return new Response(NULL_BODY_STATUSES2.has(assetRes.status) ? null : assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: assetHeaders
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ ok: false, error: String(err?.message || err || "Worker request failed") }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }
  }
};

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();
var drainBody = /* @__PURE__ */ __name(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env2, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env2);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-dd0Urs/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/common.ts
init_modules_watch_stub();
init_virtual_unenv_global_polyfill_cloudflare_unenv_preset_node_process();
init_performance2();
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env2, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env2, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env2, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env2, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-dd0Urs/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env2, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env2, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env2, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env2, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env2, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env2, ctx) => {
      this.env = env2;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  SignalingHub,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
