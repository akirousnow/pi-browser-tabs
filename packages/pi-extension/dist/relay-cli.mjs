#!/usr/bin/env node
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
      kListener: Symbol("kListener"),
      kStatusCode: Symbol("status-code"),
      kWebSocket: Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (data instanceof ArrayBuffer) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = Symbol("kDone");
    var kRun = Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = Symbol("permessage-deflate");
    var kTotalLength = Symbol("total-length");
    var kCallback = Symbol("callback");
    var kBuffers = Symbol("buffers");
    var kError = Symbol("error");
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        const params = response[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                const num = +value;
                if (!Number.isInteger(num) || num < 8 || num > 15) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = num;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              const num = +value;
              if (!Number.isInteger(num) || num < 8 || num > 15) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = num;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const data2 = bufferUtil.concat(
            this._inflate[kBuffers],
            this._inflate[kTotalLength]
          );
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      if (this[kError]) {
        this[kCallback](this[kError]);
        return;
      }
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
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
      // 0 - 15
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
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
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
      // 48 - 63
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
      // 64 - 79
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
      1,
      1,
      // 80 - 95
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
      // 96 - 111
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
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._opcode === 8 && this._state == GET_INFO) return cb();
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) return this._buffers.shift();
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        const dst = Buffer.allocUnsafe(n);
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        const buf = this.consume(2);
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = Symbol("kCode");
    var kData = Symbol("kData");
    var kError = Symbol("kError");
    var kMessage = Symbol("kMessage");
    var kReason = Symbol("kReason");
    var kTarget = Symbol("kTarget");
    var kType = Symbol("kType");
    var kWasClean = Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter2 = __require("events");
    var https = __require("https");
    var http2 = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes, createHash } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter2 {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes(16).toString("base64");
      const request = isSecure ? https.request : http2.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        req = websocket._req = request(opts);
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res) => {
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter2 = __require("events");
    var http2 = __require("http");
    var { Duplex } = __require("stream");
    var { createHash } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter2 {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http2.createServer((req, res) => {
            const body = http2.STATUS_CODES[426];
            res.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = +req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== 13 && version !== 8) {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === 8 ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http2.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http2.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/config.ts
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// ../protocol/dist/types.js
var DEFAULT_RELAY_PORT = 19222;
var DEFAULT_RELAY_HOST = "127.0.0.1";
var DEFAULT_IDLE_DETACH_MINUTES = 10;
var DEFAULT_CAP_TOKEN_TTL_MS = 30 * 60 * 1e3;
var PROTOCOL_VERSION = "0.2.0";

// ../protocol/dist/authorization.js
var RELAY_LOOPBACK_HOSTS = ["127.0.0.1"];
function isLoopbackRelayHost(host) {
  return RELAY_LOOPBACK_HOSTS.includes(host);
}
var CAP_TOKEN_PREFIX = "cap_";
function isCapabilityToken(value) {
  return typeof value === "string" && value.startsWith(CAP_TOKEN_PREFIX);
}
function normalizeAuthorizationPolicy(raw) {
  return {
    authMode: raw?.authMode === "manual-allowlist" ? "manual-allowlist" : "on-demand",
    blockedDomains: Array.isArray(raw?.blockedDomains) ? raw.blockedDomains.map((domain) => String(domain).trim()).filter(Boolean) : [],
    idleDetachMinutes: typeof raw?.idleDetachMinutes === "number" && raw.idleDetachMinutes >= 0 ? raw.idleDetachMinutes : DEFAULT_IDLE_DETACH_MINUTES
  };
}
function evaluateTabAuthorization(tab, policy) {
  if (tab.restricted) {
    return {
      ok: false,
      code: "TAB_RESTRICTED",
      message: `Chrome tab ${tab.tabId} is restricted: ${tab.restrictedReason ?? tab.url}`
    };
  }
  if (policy.authMode === "manual-allowlist" && !tab.allowed) {
    return {
      ok: false,
      code: "TAB_NOT_ALLOWED",
      message: `Chrome tab ${tab.tabId} is not allowed in manual-allowlist mode; allow it in the Chrome extension popup first`
    };
  }
  return { ok: true };
}

// ../protocol/dist/token-parser.js
function buildScopedCdpUrl(host, port, token, tabId) {
  return `ws://${host}:${port}/cdp/${encodeURIComponent(token)}/tab/${tabId}`;
}

// src/config.ts
var RelayConfigError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "RelayConfigError";
  }
};
function normalizeRelayHost(input) {
  const raw = (input ?? "").trim().toLowerCase();
  if (!raw) {
    return DEFAULT_RELAY_HOST;
  }
  const host = raw === "localhost" ? DEFAULT_RELAY_HOST : raw;
  if (!isLoopbackRelayHost(host)) {
    throw new RelayConfigError(
      `Relay host must be a loopback address (${RELAY_LOOPBACK_HOSTS.join(", ")}); refusing to use "${input}"`
    );
  }
  return host;
}
function getDefaultRelayConfigDir() {
  const override = process.env.PI_BROWSER_RELAY_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(os.homedir(), ".pi", "browser-relay");
}
function getDefaultRelayConfigPath() {
  return path.join(getDefaultRelayConfigDir(), "config.json");
}
function generateAuthToken() {
  return crypto.randomBytes(24).toString("base64url");
}
function readRelayConfig(configPath = getDefaultRelayConfigPath()) {
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.token === "string" && parsed.token.length >= 16 && typeof parsed.port === "number" && Number.isInteger(parsed.port) && parsed.port >= 0 && parsed.port <= 65535) {
      return {
        host: typeof parsed.host === "string" && parsed.host ? parsed.host : DEFAULT_RELAY_HOST,
        port: parsed.port,
        token: parsed.token,
        pid: typeof parsed.pid === "number" ? parsed.pid : void 0,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now()
      };
    }
    return null;
  } catch {
    return null;
  }
}
function writeRelayConfig(config, configPath = getDefaultRelayConfigPath()) {
  const dir = path.dirname(configPath);
  fs.mkdirSync(dir, { recursive: true, mode: 448 });
  const tempPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(config, null, 2)}
`, {
    encoding: "utf8",
    mode: 384
  });
  fs.renameSync(tempPath, configPath);
  try {
    fs.chmodSync(configPath, 384);
  } catch {
  }
}
function ensureRelayConfig(options) {
  const configPath = options?.configPath ?? getDefaultRelayConfigPath();
  const existing = readRelayConfig(configPath);
  const envPort = process.env.PI_BROWSER_RELAY_PORT ? Number.parseInt(process.env.PI_BROWSER_RELAY_PORT, 10) : void 0;
  const envToken = process.env.PI_BROWSER_RELAY_TOKEN?.trim();
  const next = {
    host: normalizeRelayHost(options?.host ?? existing?.host),
    port: options?.port ?? (envPort && Number.isInteger(envPort) ? envPort : void 0) ?? existing?.port ?? DEFAULT_RELAY_PORT,
    token: options?.token ?? envToken ?? existing?.token ?? generateAuthToken(),
    pid: existing?.pid,
    updatedAt: Date.now()
  };
  if (!existing || existing.host !== next.host || existing.port !== next.port || existing.token !== next.token) {
    writeRelayConfig(next, configPath);
  }
  return next;
}

// src/server.ts
import http from "node:http";

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// src/auth.ts
import crypto2 from "node:crypto";
function safeTokenEquals(provided, expected) {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto2.timingSafeEqual(a, b);
}
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string") {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  const altHeader = req.headers["x-relay-token"];
  if (typeof altHeader === "string" && altHeader.trim()) {
    return altHeader.trim();
  }
  return void 0;
}
function validateExtensionUpgrade(req, url, expectedToken, options) {
  const origin = req.headers.origin;
  if (!options?.allowTestOrigin) {
    if (!origin || !origin.startsWith("chrome-extension://")) {
      return { ok: false, reason: "Invalid or missing chrome-extension Origin header" };
    }
    if (options?.allowedExtensionId) {
      const expectedOrigin = `chrome-extension://${options.allowedExtensionId}`;
      if (origin !== expectedOrigin) {
        return { ok: false, reason: "Extension ID mismatch" };
      }
    }
  }
  const token = extractBearerToken(req) ?? url.searchParams.get("token") ?? void 0;
  if (!safeTokenEquals(token, expectedToken)) {
    return { ok: false, reason: "Invalid relay token" };
  }
  return { ok: true };
}
function validateCdpRequest(req, url, expectedToken, pathToken, verifyScopedToken) {
  const origin = req.headers.origin;
  if (origin && !origin.startsWith("chrome-extension://")) {
    return { ok: false, reason: "Cross-origin browser requests are forbidden on CDP endpoints" };
  }
  const token = pathToken ?? extractBearerToken(req) ?? url.searchParams.get("token") ?? void 0;
  if (safeTokenEquals(token, expectedToken)) {
    return { ok: true };
  }
  if (token && verifyScopedToken && verifyScopedToken(token)) {
    return { ok: true };
  }
  return { ok: false, reason: "Unauthorized CDP request" };
}
function validateApiRequest(req, url, expectedToken) {
  const origin = req.headers.origin;
  if (origin && !origin.startsWith("chrome-extension://")) {
    return { ok: false, reason: "Cross-origin browser requests are forbidden on API endpoints" };
  }
  const token = extractBearerToken(req) ?? url.searchParams.get("token") ?? void 0;
  if (!safeTokenEquals(token, expectedToken)) {
    return { ok: false, reason: "Unauthorized API request" };
  }
  return { ok: true };
}

// src/cdp-router.ts
import crypto4 from "node:crypto";

// src/ext-hub.ts
import crypto3 from "node:crypto";
import { EventEmitter } from "node:events";
var RelayRpcError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "RelayRpcError";
    this.code = code;
  }
};
var FALLBACK_BROWSER_PRODUCT = "Chrome/158.0.0.0";
var FALLBACK_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
var ExtHub = class extends EventEmitter {
  ws = null;
  extensionId;
  browserProduct = FALLBACK_BROWSER_PRODUCT;
  userAgent = FALLBACK_USER_AGENT;
  policy = normalizeAuthorizationPolicy(void 0);
  tabs = /* @__PURE__ */ new Map();
  pendingRpcs = /* @__PURE__ */ new Map();
  pendingAttaches = /* @__PURE__ */ new Map();
  lastActivityAt = /* @__PURE__ */ new Map();
  activeCdpRefs = /* @__PURE__ */ new Map();
  tabCapTokens = /* @__PURE__ */ new Map();
  lastPongAt = 0;
  heartbeatTimer = null;
  idleTimer = null;
  host;
  port;
  rpcTimeoutMs;
  heartbeatIntervalMs;
  heartbeatTimeoutMs;
  idleCheckIntervalMs;
  capTokenTtlMs;
  constructor(options) {
    super();
    this.host = options.host;
    this.port = options.port;
    this.rpcTimeoutMs = options.rpcTimeoutMs ?? 3e4;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15e3;
    this.heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 35e3;
    this.idleCheckIntervalMs = options.idleCheckIntervalMs ?? 3e4;
    this.capTokenTtlMs = options.capTokenTtlMs ?? DEFAULT_CAP_TOKEN_TTL_MS;
    this.idleTimer = setInterval(() => {
      this.runIdleMaintenance();
    }, this.idleCheckIntervalMs);
    this.idleTimer.unref();
  }
  getBrowserVersionInfo() {
    return {
      product: this.browserProduct,
      userAgent: this.userAgent
    };
  }
  /**
   * Issue or slide-renew a short-lived capability token strictly scoped to one tabId.
   * Keeps the master relay token out of LLM context and shell histories while keeping
   * a stable URL across consecutive commands in the same `agent-browser` session.
   */
  issueTabCapToken(tabId) {
    const now = Date.now();
    const existing = this.tabCapTokens.get(tabId);
    if (existing && existing.expiresAt > now) {
      existing.expiresAt = now + this.capTokenTtlMs;
      return { token: existing.token, expiresAt: existing.expiresAt };
    }
    const token = `${CAP_TOKEN_PREFIX}${crypto3.randomBytes(18).toString("base64url")}`;
    const expiresAt = now + this.capTokenTtlMs;
    this.tabCapTokens.set(tabId, { token, expiresAt });
    return { token, expiresAt };
  }
  verifyTabCapToken(provided, tabId) {
    const entry = this.tabCapTokens.get(tabId);
    if (!entry) return false;
    const now = Date.now();
    if (entry.expiresAt <= now) {
      this.tabCapTokens.delete(tabId);
      return false;
    }
    if (!safeTokenEquals(provided, entry.token)) {
      return false;
    }
    entry.expiresAt = now + this.capTokenTtlMs;
    return true;
  }
  /** Current capability token for a tab, dropping the grant if it already expired. */
  getTabCapToken(tabId) {
    const entry = this.tabCapTokens.get(tabId);
    if (!entry) return void 0;
    if (entry.expiresAt <= Date.now()) {
      this.tabCapTokens.delete(tabId);
      return void 0;
    }
    return entry.token;
  }
  /**
   * Whether the credential a live CDP client presented is still the tab's current grant.
   * A client that handshook with the master relay token has no per-tab grant, so its
   * authorization is decided by the tab's mount state alone.
   */
  isTabCapTokenCurrent(token, tabId) {
    if (!token) return true;
    const current = this.getTabCapToken(tabId);
    return current !== void 0 && safeTokenEquals(token, current);
  }
  /**
   * Slide the grant expiry after an authorized command, mirroring what the handshake
   * verifier does on reconnect, so only genuinely idle grants expire.
   */
  renewTabCapToken(tabId) {
    const entry = this.tabCapTokens.get(tabId);
    if (entry && entry.expiresAt > Date.now()) {
      entry.expiresAt = Date.now() + this.capTokenTtlMs;
    }
  }
  revokeTabCapToken(tabId) {
    this.tabCapTokens.delete(tabId);
  }
  /**
   * Invalidate every grant for a tab and tell `CdpRouter` to tear down the CDP sessions
   * that were riding on it. Emitting is what makes revocation immediate for open sockets.
   */
  revokeTabAuthorization(tabId, reason) {
    this.revokeTabCapToken(tabId);
    this.emit("authorizationRevoked", { tabId, reason });
  }
  setBoundPort(port) {
    this.port = port;
  }
  /**
   * Install a new policy and enforce it against what is already mounted: a policy change is
   * a transition, so a tab that used to pass and no longer does loses its grant right away
   * instead of keeping a live CDP session that the new policy forbids.
   */
  applyPolicy(raw) {
    const previous = this.policy;
    this.policy = normalizeAuthorizationPolicy(raw);
    this.emit("statusChanged", this.getStatus());
    this.recheckPolicyTightening(previous);
  }
  /** Reason a tab went from operable to inoperable, or undefined when nothing changed. */
  authorizationLoss(before, after) {
    if (!evaluateTabAuthorization(before.tab, before.policy).ok) return void 0;
    const next = evaluateTabAuthorization(after.tab, after.policy);
    return next.ok ? void 0 : next.code;
  }
  /**
   * Drop the mount and the grant of a tab that is no longer authorized, then ask Chrome to
   * detach so no debugger session survives the revocation. Emitting `authorizationRevoked`
   * is what closes live CDP sockets; the detach is best-effort on top of that.
   */
  revokeLostAuthorization(tabId, reason, wasMounted) {
    const tab = this.tabs.get(tabId);
    if (tab) tab.attached = false;
    this.lastActivityAt.delete(tabId);
    this.revokeTabAuthorization(tabId, reason);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    if (!wasMounted || !this.isExtensionConnected()) return;
    void this.detachTab(tabId).catch(() => {
    });
  }
  recheckPolicyTightening(previousPolicy) {
    for (const tab of [...this.tabs.values()]) {
      if (!tab.attached) continue;
      const loss = this.authorizationLoss(
        { tab, policy: previousPolicy },
        { tab, policy: this.policy }
      );
      if (!loss) continue;
      this.revokeLostAuthorization(tab.tabId, loss, true);
    }
  }
  isExtensionConnected() {
    return this.ws !== null && this.ws.readyState === 1;
  }
  getStatus() {
    const attachedTabIds = [];
    for (const tab of this.tabs.values()) {
      if (tab.attached) attachedTabIds.push(tab.tabId);
    }
    return {
      version: PROTOCOL_VERSION,
      host: this.host,
      port: this.port,
      pid: process.pid,
      extensionConnected: this.isExtensionConnected(),
      extensionId: this.extensionId,
      tabCount: this.tabs.size,
      attachedTabIds,
      ...this.policy,
      blockedDomains: [...this.policy.blockedDomains]
    };
  }
  getTabs() {
    return [...this.tabs.values()].sort((a, b) => {
      if (a.windowId !== b.windowId) return a.windowId - b.windowId;
      return a.index - b.index;
    });
  }
  getTab(tabId) {
    return this.tabs.get(tabId);
  }
  getActiveTab() {
    const activeTabs = [...this.tabs.values()].filter((t) => t.active);
    if (activeTabs.length === 0) return void 0;
    activeTabs.sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0));
    return activeTabs[0];
  }
  incrementCdpRef(tabId) {
    this.activeCdpRefs.set(tabId, (this.activeCdpRefs.get(tabId) ?? 0) + 1);
    this.touchTabActivity(tabId);
  }
  decrementCdpRef(tabId) {
    const current = this.activeCdpRefs.get(tabId) ?? 0;
    if (current <= 1) {
      this.activeCdpRefs.delete(tabId);
    } else {
      this.activeCdpRefs.set(tabId, current - 1);
    }
    this.touchTabActivity(tabId);
  }
  touchTabActivity(tabId) {
    this.lastActivityAt.set(tabId, Date.now());
  }
  handleExtensionConnection(ws) {
    if (this.ws && this.ws !== ws) {
      const old = this.ws;
      this.ws = null;
      this.stopHeartbeat();
      try {
        old.close(4001, "Replaced by newer extension connection");
      } catch {
      }
      this.rejectAllPending("EXTENSION_DISCONNECTED", "Chrome extension reconnected");
    }
    this.ws = ws;
    this.lastPongAt = Date.now();
    this.startHeartbeat();
    ws.on("message", (raw) => {
      this.handleRawMessage(raw.toString("utf8"));
    });
    ws.on("close", () => {
      if (this.ws === ws) {
        this.ws = null;
        this.extensionId = void 0;
        this.stopHeartbeat();
        const revokedTabIds = [...this.tabs.keys()];
        this.tabs.clear();
        this.lastActivityAt.clear();
        this.pendingAttaches.clear();
        this.tabCapTokens.clear();
        this.rejectAllPending("EXTENSION_DISCONNECTED", "Chrome extension disconnected");
        for (const tabId of revokedTabIds) {
          this.emit("authorizationRevoked", {
            tabId,
            reason: "EXTENSION_DISCONNECTED"
          });
        }
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
      }
    });
    ws.on("error", () => {
    });
    this.emit("statusChanged", this.getStatus());
  }
  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== 1) return;
      if (Date.now() - this.lastPongAt > this.heartbeatTimeoutMs) {
        try {
          this.ws.terminate();
        } catch {
        }
        return;
      }
      this.sendToExt({ type: "ping", ts: Date.now() });
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }
  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
  sendToExt(msg) {
    if (!this.ws || this.ws.readyState !== 1) {
      throw new RelayRpcError("EXTENSION_DISCONNECTED", "Chrome extension is not connected");
    }
    this.ws.send(JSON.stringify(msg));
  }
  handleRawMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    switch (msg.type) {
      case "pong": {
        this.lastPongAt = Date.now();
        break;
      }
      case "hello": {
        this.lastPongAt = Date.now();
        this.extensionId = msg.extensionId;
        if (msg.browserProduct) {
          this.browserProduct = msg.browserProduct;
        }
        if (msg.userAgent) {
          this.userAgent = msg.userAgent;
        }
        this.applyPolicy(msg);
        break;
      }
      case "settings.updated": {
        this.applyPolicy(msg);
        break;
      }
      case "tabs.sync": {
        const losses = [];
        for (const tab of msg.tabs) {
          const prev = this.tabs.get(tab.tabId);
          if (!prev) continue;
          const reason = this.authorizationLoss(
            { tab: prev, policy: this.policy },
            { tab, policy: this.policy }
          );
          if (reason) {
            losses.push({ tabId: tab.tabId, reason, wasMounted: prev.attached });
          }
        }
        this.tabs.clear();
        for (const tab of msg.tabs) {
          const current = evaluateTabAuthorization(tab, this.policy).ok ? tab : { ...tab, attached: false };
          this.tabs.set(current.tabId, current);
          if (current.attached && !this.lastActivityAt.has(current.tabId)) {
            this.lastActivityAt.set(current.tabId, Date.now());
          }
        }
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        for (const loss of losses) {
          this.revokeLostAuthorization(loss.tabId, loss.reason, loss.wasMounted);
        }
        break;
      }
      case "tab.updated": {
        const prev = this.tabs.get(msg.tab.tabId);
        const merged = {
          ...msg.tab,
          openerTabId: msg.tab.openerTabId ?? prev?.openerTabId,
          lastActiveAt: msg.tab.active ? Date.now() : prev?.lastActiveAt
        };
        const loss = prev ? this.authorizationLoss(
          { tab: prev, policy: this.policy },
          { tab: merged, policy: this.policy }
        ) : void 0;
        const wasMounted = prev?.attached ?? false;
        if (!evaluateTabAuthorization(merged, this.policy).ok) {
          merged.attached = false;
        }
        this.tabs.set(merged.tabId, merged);
        if (!prev) {
          this.emit("tabCreated", merged);
        }
        this.emit("tabUpdated", merged);
        if (loss) {
          this.revokeLostAuthorization(merged.tabId, loss, wasMounted);
          break;
        }
        this.emit("tabsChanged", this.getTabs());
        if (prev?.attached !== merged.attached) {
          this.emit("statusChanged", this.getStatus());
        }
        break;
      }
      case "tab.removed": {
        const existed = this.tabs.delete(msg.tabId);
        this.lastActivityAt.delete(msg.tabId);
        this.pendingAttaches.delete(msg.tabId);
        this.tabCapTokens.delete(msg.tabId);
        if (existed) {
          this.emit("tabRemoved", msg.tabId);
          this.revokeTabAuthorization(msg.tabId, "TAB_NOT_FOUND");
          this.emit("tabsChanged", this.getTabs());
          this.emit("statusChanged", this.getStatus());
        }
        break;
      }
      case "tab.activated": {
        const now = Date.now();
        for (const tab of this.tabs.values()) {
          if (tab.windowId === msg.windowId) {
            tab.active = tab.tabId === msg.tabId;
            if (tab.active) {
              tab.lastActiveAt = now;
            }
          }
        }
        this.emit("tabsChanged", this.getTabs());
        break;
      }
      case "debugger.event": {
        this.touchTabActivity(msg.tabId);
        this.emit("debuggerEvent", {
          tabId: msg.tabId,
          sessionId: msg.sessionId,
          method: msg.method,
          params: msg.params
        });
        break;
      }
      case "debugger.detached": {
        const tab = this.tabs.get(msg.tabId);
        if (tab) {
          tab.attached = false;
        }
        this.lastActivityAt.delete(msg.tabId);
        this.revokeTabAuthorization(msg.tabId, "DEBUGGER_DETACHED");
        this.emit("debuggerDetached", { tabId: msg.tabId, reason: msg.reason });
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        break;
      }
      case "rpc.response": {
        const pending = this.pendingRpcs.get(msg.id);
        if (!pending) break;
        clearTimeout(pending.timer);
        this.pendingRpcs.delete(msg.id);
        if (msg.ok) {
          pending.resolve(msg.result);
        } else {
          pending.reject(new RelayRpcError(msg.errorCode, msg.errorMessage));
        }
        break;
      }
    }
  }
  rejectAllPending(code, message) {
    for (const [id, pending] of this.pendingRpcs) {
      clearTimeout(pending.timer);
      pending.reject(new RelayRpcError(code, message));
      this.pendingRpcs.delete(id);
    }
  }
  callExt(method, params, timeoutMs = this.rpcTimeoutMs) {
    if (!this.isExtensionConnected()) {
      return Promise.reject(
        new RelayRpcError("EXTENSION_DISCONNECTED", "Chrome extension is not connected to relay")
      );
    }
    const id = crypto3.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(id);
        reject(new RelayRpcError("TIMEOUT", `Extension RPC timed out: ${method}`));
      }, timeoutMs);
      timer.unref();
      this.pendingRpcs.set(id, {
        resolve,
        reject,
        timer
      });
      try {
        this.sendToExt({ type: "rpc.request", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this.pendingRpcs.delete(id);
        reject(
          err instanceof RelayRpcError ? err : new RelayRpcError("INTERNAL_ERROR", String(err))
        );
      }
    });
  }
  /**
   * Single source of truth for "may this tab be driven right now": it exists, it is not
   * restricted, and it passes the manual allowlist. Every CDP command and every mount goes
   * through this, so policy drift cannot happen in two places.
   */
  assertTabOperable(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) {
      throw new RelayRpcError("TAB_NOT_FOUND", `Chrome tab ${tabId} not found or already closed`);
    }
    const authorization = evaluateTabAuthorization(tab, this.policy);
    if (!authorization.ok) {
      throw new RelayRpcError(authorization.code, authorization.message);
    }
    return tab;
  }
  async ensureAttached(tabId) {
    const tab = this.assertTabOperable(tabId);
    this.touchTabActivity(tabId);
    if (tab.attached) {
      return toCdpTargetInfo(tab);
    }
    const inflight = this.pendingAttaches.get(tabId);
    if (inflight) {
      return inflight;
    }
    const promise = (async () => {
      try {
        const res = await this.callExt(
          "debugger.attach",
          { tabId }
        );
        const updated = this.tabs.get(tabId);
        if (updated) {
          updated.attached = true;
        }
        this.touchTabActivity(tabId);
        this.emit("tabsChanged", this.getTabs());
        this.emit("statusChanged", this.getStatus());
        return res.targetInfo;
      } finally {
        this.pendingAttaches.delete(tabId);
      }
    })();
    this.pendingAttaches.set(tabId, promise);
    return promise;
  }
  async detachTab(tabId) {
    if (!this.isExtensionConnected()) return false;
    const res = await this.callExt("debugger.detach", { tabId });
    this.markTabDetached(tabId, "DEBUGGER_DETACHED");
    return res.detached;
  }
  /** Clear mount state, revoke the grant and notify live CDP clients in one place. */
  markTabDetached(tabId, reason) {
    const tab = this.tabs.get(tabId);
    if (tab) {
      tab.attached = false;
    }
    this.lastActivityAt.delete(tabId);
    this.revokeTabAuthorization(tabId, reason);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
  }
  async detachAll() {
    const detached = [];
    for (const tab of this.tabs.values()) {
      if (tab.attached) {
        try {
          await this.detachTab(tab.tabId);
          detached.push(tab.tabId);
        } catch {
        }
      }
    }
    return detached;
  }
  async sendCdpCommand(tabId, method, params, sessionId) {
    this.touchTabActivity(tabId);
    try {
      return await this.callExt("debugger.sendCommand", {
        tabId,
        sessionId,
        method,
        params
      });
    } catch (err) {
      if (err instanceof RelayRpcError && err.code === "DEBUGGER_DETACHED") {
        this.markTabDetached(tabId, "DEBUGGER_DETACHED");
      }
      throw err;
    }
  }
  async createTab(url, active = false) {
    const tab = await this.callExt("tab.create", { url, active });
    this.tabs.set(tab.tabId, tab);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    return tab;
  }
  async activateTab(tabId) {
    const tab = await this.callExt("tab.activate", { tabId });
    this.tabs.set(tab.tabId, tab);
    this.emit("tabsChanged", this.getTabs());
    return tab;
  }
  async closeTab(tabId) {
    const res = await this.callExt("tab.close", { tabId });
    this.tabs.delete(tabId);
    this.lastActivityAt.delete(tabId);
    this.emit("tabsChanged", this.getTabs());
    this.emit("statusChanged", this.getStatus());
    return res.closed;
  }
  runIdleMaintenance() {
    this.reapExpiredCapGrants();
    void this.reapIdleAttachedTabs();
  }
  /**
   * Idle timer pass: an expired grant is a full revocation, not just a deleted token. The
   * mount has to go with it, otherwise `POST /attach` would see `attached: true` and reuse
   * the still-open `chrome.debugger` session instead of mounting the tab again.
   */
  reapExpiredCapGrants() {
    const now = Date.now();
    for (const [tabId, entry] of [...this.tabCapTokens]) {
      if (entry.expiresAt > now) continue;
      const wasMounted = this.tabs.get(tabId)?.attached ?? false;
      this.revokeLostAuthorization(tabId, "CAP_EXPIRED", wasMounted);
    }
  }
  async reapIdleAttachedTabs() {
    if (!this.isExtensionConnected() || this.policy.idleDetachMinutes <= 0) {
      return;
    }
    const maxIdleMs = this.policy.idleDetachMinutes * 6e4;
    const now = Date.now();
    for (const tab of this.tabs.values()) {
      if (!tab.attached) continue;
      if ((this.activeCdpRefs.get(tab.tabId) ?? 0) > 0) continue;
      const last = this.lastActivityAt.get(tab.tabId) ?? 0;
      if (now - last >= maxIdleMs) {
        try {
          await this.detachTab(tab.tabId);
        } catch {
        }
      }
    }
  }
  dispose() {
    this.stopHeartbeat();
    if (this.idleTimer) {
      clearInterval(this.idleTimer);
      this.idleTimer = null;
    }
    this.rejectAllPending("EXTENSION_DISCONNECTED", "Relay server shutting down");
    if (this.ws) {
      try {
        this.ws.close(1001, "Relay shutting down");
      } catch {
      }
      this.ws = null;
    }
  }
};
function toTargetId(tabId) {
  return `tab-${tabId}`;
}
function parseTargetId(targetId) {
  if (!targetId) return null;
  const match = targetId.match(/^(?:tab-)?(\d+)$/);
  if (!match?.[1]) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function toCdpTargetInfo(tab) {
  return {
    targetId: toTargetId(tab.tabId),
    type: "page",
    title: tab.title || "",
    url: tab.url || "about:blank",
    attached: tab.attached,
    canAccessOpener: false
  };
}

// src/cdp-router.ts
var CdpRouter = class {
  clients = /* @__PURE__ */ new Set();
  extHub;
  constructor(extHub) {
    this.extHub = extHub;
    extHub.on("debuggerEvent", (payload) => {
      this.handleExtensionDebuggerEvent(payload);
    });
    extHub.on("debuggerDetached", ({ tabId, reason }) => {
      this.handleExtensionDebuggerDetached(tabId, reason);
    });
    extHub.on("tabCreated", (tab) => {
      this.handleTabCreated(tab);
    });
    extHub.on("tabUpdated", (tab) => {
      this.handleTabUpdated(tab);
    });
    extHub.on("tabRemoved", (tabId) => {
      this.handleTabRemoved(tabId);
    });
    extHub.on("authorizationRevoked", (payload) => {
      this.handleAuthorizationRevoked(payload.tabId, payload.reason);
    });
  }
  handleConnection(ws, scope) {
    const client = {
      id: crypto4.randomBytes(4).toString("hex"),
      ws,
      scope,
      discoverTargets: false,
      autoAttach: false,
      directPageMode: false,
      rootSessionsByTab: /* @__PURE__ */ new Map(),
      sessionRoutes: /* @__PURE__ */ new Map(),
      childReverseMap: /* @__PURE__ */ new Map(),
      heldTabRefs: /* @__PURE__ */ new Set(),
      announcedTargets: /* @__PURE__ */ new Map()
    };
    this.clients.add(client);
    ws.on("message", (raw) => {
      void this.handleClientMessage(client, raw.toString("utf8"));
    });
    ws.on("close", () => {
      this.cleanupClient(client);
    });
    ws.on("error", () => {
      this.cleanupClient(client);
    });
  }
  cleanupClient(client) {
    if (!this.clients.delete(client)) return;
    for (const tabId of client.heldTabRefs) {
      this.extHub.decrementCdpRef(tabId);
    }
    client.heldTabRefs.clear();
    client.rootSessionsByTab.clear();
    client.sessionRoutes.clear();
    client.childReverseMap.clear();
    client.announcedTargets.clear();
  }
  sendJson(ws, payload) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }
  sendResult(ws, id, result, sessionId) {
    const msg = { id, result: result ?? {} };
    if (sessionId) msg.sessionId = sessionId;
    this.sendJson(ws, msg);
  }
  sendError(ws, id, code, message, sessionId) {
    const msg = { id, error: { code, message } };
    if (sessionId) msg.sessionId = sessionId;
    this.sendJson(ws, msg);
  }
  isTabInScope(client, tabId) {
    if (client.scope.kind === "all") return true;
    return client.scope.allowedTabIds.has(tabId);
  }
  getScopedTabs(client) {
    const visibleTabs = this.extHub.getTabs().filter((t) => !t.restricted);
    if (client.scope.kind === "all") {
      return visibleTabs;
    }
    const { primaryTabId, allowedTabIds } = client.scope;
    const filtered = visibleTabs.filter((t) => allowedTabIds.has(t.tabId));
    filtered.sort((a, b) => {
      if (a.tabId === primaryTabId) return -1;
      if (b.tabId === primaryTabId) return 1;
      return a.index - b.index;
    });
    return filtered;
  }
  holdTabRef(client, tabId) {
    if (!client.heldTabRefs.has(tabId)) {
      client.heldTabRefs.add(tabId);
      this.extHub.incrementCdpRef(tabId);
    }
  }
  releaseTabRef(client, tabId) {
    if (client.heldTabRefs.delete(tabId)) {
      this.extHub.decrementCdpRef(tabId);
    }
  }
  async attachTabForClient(client, tabId, emitAttachedEvent) {
    const targetInfo = await this.extHub.ensureAttached(tabId);
    this.holdTabRef(client, tabId);
    let sessionId = client.rootSessionsByTab.get(tabId);
    const isNew = !sessionId;
    if (!sessionId) {
      sessionId = `pi-s-${client.id}-${tabId}`;
      client.rootSessionsByTab.set(tabId, sessionId);
      client.sessionRoutes.set(sessionId, { tabId });
    }
    if (isNew) {
      void this.extHub.sendCdpCommand(tabId, "Target.setAutoAttach", {
        autoAttach: true,
        waitForDebuggerOnStart: false,
        flatten: true
      }).catch(() => {
      });
    }
    const attachedInfo = { ...targetInfo, attached: true };
    if (emitAttachedEvent && isNew) {
      this.sendJson(client.ws, {
        method: "Target.attachedToTarget",
        params: {
          sessionId,
          targetInfo: attachedInfo,
          waitingForDebugger: false
        }
      });
    }
    return { sessionId, targetInfo: attachedInfo };
  }
  async handleClientMessage(client, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof msg.id !== "number" || typeof msg.method !== "string") {
      return;
    }
    try {
      const targetTabId = this.resolveCommandTabId(client, msg);
      if (targetTabId !== void 0) {
        this.assertClientTabAccess(client, targetTabId);
      }
      if (msg.sessionId) {
        await this.handleSessionCommand(client, msg);
      } else {
        await this.handleRootCommand(client, msg);
      }
    } catch (err) {
      const message = err instanceof RelayRpcError ? `[${err.code}] ${err.message}` : err instanceof Error ? err.message : String(err);
      const isMethodNotFound = message.toLowerCase().includes("wasn't found");
      this.sendError(client.ws, msg.id, isMethodNotFound ? -32601 : -32e3, message, msg.sessionId);
      if (err instanceof RelayRpcError && err.code === "UNAUTHORIZED") {
        this.closeUnauthorized(client, "UNAUTHORIZED");
      }
    }
  }
  /** Resolve the tab a message targets: session routes win, then the message's own target. */
  resolveCommandTabId(client, msg) {
    if (msg.sessionId) {
      return client.sessionRoutes.get(msg.sessionId)?.tabId;
    }
    if (client.scope.kind === "tab") return client.scope.primaryTabId;
    const targetId = msg.params?.targetId;
    return typeof targetId === "string" ? parseTargetId(targetId) ?? void 0 : void 0;
  }
  /**
   * Authorization gate applied to every client message before dispatch. A revoked grant, a
   * restricted page or an out-of-scope tab can never reach the Chrome extension.
   */
  assertClientTabAccess(client, tabId) {
    if (client.scope.kind === "all") {
      this.extHub.assertTabOperable(tabId);
      return;
    }
    if (!client.scope.allowedTabIds.has(tabId)) {
      throw new RelayRpcError(
        "TAB_NOT_ALLOWED",
        `Chrome tab ${tabId} is outside this CDP client scope`
      );
    }
    const primaryTabId = client.scope.primaryTabId;
    if (!this.extHub.isTabCapTokenCurrent(client.scope.grantToken, primaryTabId)) {
      throw new RelayRpcError(
        "UNAUTHORIZED",
        `Capability grant for Chrome tab ${primaryTabId} is no longer valid; re-attach the tab for a new grant`
      );
    }
    if (client.scope.grantToken) {
      this.extHub.renewTabCapToken(primaryTabId);
    }
    this.extHub.assertTabOperable(tabId);
  }
  async handleRootCommand(client, msg) {
    const params = msg.params ?? {};
    switch (msg.method) {
      case "Browser.getVersion": {
        const versionInfo = this.extHub.getBrowserVersionInfo();
        this.sendResult(client.ws, msg.id, {
          protocolVersion: "1.3",
          product: versionInfo.product,
          revision: "@pi-browser-relay",
          userAgent: versionInfo.userAgent,
          jsVersion: "14.0.0"
        });
        return;
      }
      case "Browser.close": {
        this.sendResult(client.ws, msg.id, {});
        setImmediate(() => {
          try {
            client.ws.close(1e3, "CDP session closed");
          } catch {
          }
        });
        return;
      }
      case "Browser.getWindowForTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        const tabId = parseTargetId(targetId) ?? (client.scope.kind === "tab" ? client.scope.primaryTabId : void 0);
        const tab = tabId ? this.extHub.getTab(tabId) : void 0;
        this.sendResult(client.ws, msg.id, {
          windowId: tab?.windowId ?? 1,
          bounds: {
            left: 0,
            top: 0,
            width: 1280,
            height: 800,
            windowState: "normal"
          }
        });
        return;
      }
      case "Browser.getWindowBounds": {
        this.sendResult(client.ws, msg.id, {
          bounds: {
            left: 0,
            top: 0,
            width: 1280,
            height: 800,
            windowState: "normal"
          }
        });
        return;
      }
      case "Browser.setWindowBounds":
      case "Target.setRemoteLocations": {
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.getBrowserContexts": {
        this.sendResult(client.ws, msg.id, { browserContextIds: [] });
        return;
      }
      case "Target.createBrowserContext": {
        this.sendResult(client.ws, msg.id, { browserContextId: "default" });
        return;
      }
      case "Target.disposeBrowserContext": {
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.getTargets": {
        const tabs = this.getScopedTabs(client);
        const targetInfos = tabs.map((tab) => ({
          ...toCdpTargetInfo(tab),
          attached: client.rootSessionsByTab.has(tab.tabId) || tab.attached
        }));
        this.sendResult(client.ws, msg.id, { targetInfos });
        return;
      }
      case "Target.getTargetInfo": {
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        const tabId = parseTargetId(targetId) ?? (client.scope.kind === "tab" ? client.scope.primaryTabId : void 0);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? "default"}`);
        }
        const tab = this.extHub.getTab(tabId);
        if (!tab) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Tab ${tabId} not found`);
        }
        this.sendResult(client.ws, msg.id, { targetInfo: toCdpTargetInfo(tab) });
        return;
      }
      case "Target.setDiscoverTargets": {
        client.discoverTargets = Boolean(params.discover);
        if (client.discoverTargets) {
          for (const tab of this.getScopedTabs(client)) {
            const info = toCdpTargetInfo(tab);
            client.announcedTargets.set(tab.tabId, JSON.stringify(info));
            this.sendJson(client.ws, {
              method: "Target.targetCreated",
              params: { targetInfo: info }
            });
          }
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.setAutoAttach": {
        client.autoAttach = Boolean(params.autoAttach);
        if (client.autoAttach) {
          const tabs = this.getScopedTabs(client);
          for (const tab of tabs) {
            try {
              await this.attachTabForClient(client, tab.tabId, true);
            } catch (err) {
              if (client.scope.kind === "tab" && tab.tabId === client.scope.primaryTabId) {
                throw err;
              }
            }
          }
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.attachToTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        const { sessionId } = await this.attachTabForClient(client, tabId, true);
        this.sendResult(client.ws, msg.id, { sessionId });
        return;
      }
      case "Target.detachFromTarget": {
        const sessionId = typeof params.sessionId === "string" ? params.sessionId : void 0;
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        let tabId = parseTargetId(targetId);
        let resolvedSessionId = sessionId;
        if (sessionId) {
          const route = client.sessionRoutes.get(sessionId);
          if (route) {
            tabId = route.tabId;
            if (!route.childSessionId) {
              client.rootSessionsByTab.delete(route.tabId);
            } else {
              client.childReverseMap.delete(`${route.tabId}:${route.childSessionId}`);
            }
            client.sessionRoutes.delete(sessionId);
          }
        } else if (tabId) {
          resolvedSessionId = client.rootSessionsByTab.get(tabId);
          if (resolvedSessionId) {
            client.rootSessionsByTab.delete(tabId);
            client.sessionRoutes.delete(resolvedSessionId);
          }
        }
        if (tabId && !client.rootSessionsByTab.has(tabId)) {
          this.releaseTabRef(client, tabId);
        }
        if (resolvedSessionId) {
          this.sendJson(client.ws, {
            method: "Target.detachedFromTarget",
            params: {
              sessionId: resolvedSessionId,
              targetId: tabId ? toTargetId(tabId) : void 0
            }
          });
        }
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.activateTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        await this.extHub.activateTab(tabId);
        this.sendResult(client.ws, msg.id, {});
        return;
      }
      case "Target.createTarget": {
        if (client.scope.kind === "tab") {
          throw new RelayRpcError(
            "TAB_NOT_ALLOWED",
            "Creating Chrome tabs requires the global CDP scope (/cdp/<token>/all); a tab-scoped grant cannot widen itself"
          );
        }
        const url = typeof params.url === "string" ? params.url : "about:blank";
        const tab = await this.extHub.createTab(url, false);
        const targetInfo = toCdpTargetInfo(tab);
        if (client.discoverTargets) {
          client.announcedTargets.set(tab.tabId, JSON.stringify(targetInfo));
          this.sendJson(client.ws, {
            method: "Target.targetCreated",
            params: { targetInfo }
          });
        }
        if (client.autoAttach && !tab.restricted) {
          try {
            await this.attachTabForClient(client, tab.tabId, true);
          } catch {
          }
        }
        this.sendResult(client.ws, msg.id, { targetId: toTargetId(tab.tabId) });
        return;
      }
      case "Target.closeTarget": {
        const targetId = typeof params.targetId === "string" ? params.targetId : void 0;
        const tabId = parseTargetId(targetId);
        if (!tabId || !this.isTabInScope(client, tabId)) {
          throw new RelayRpcError("TAB_NOT_FOUND", `Target not found in scope: ${targetId ?? ""}`);
        }
        await this.extHub.closeTab(tabId);
        this.sendResult(client.ws, msg.id, { success: true });
        return;
      }
      default: {
        if (client.scope.kind === "tab") {
          const tabId = client.scope.primaryTabId;
          const tab = this.extHub.assertTabOperable(tabId);
          if (!tab.attached) {
            throw new RelayRpcError(
              "DEBUGGER_DETACHED",
              `Chrome tab ${tabId} is no longer attached; re-attach it to obtain a new grant`
            );
          }
          this.holdTabRef(client, tabId);
          client.directPageMode = true;
          const result = await this.extHub.sendCdpCommand(tabId, msg.method, msg.params);
          this.sendResult(client.ws, msg.id, result ?? {});
          return;
        }
        this.sendError(client.ws, msg.id, -32601, `Unsupported browser-level CDP method: ${msg.method}`);
      }
    }
  }
  async handleSessionCommand(client, msg) {
    const sessionId = msg.sessionId;
    const route = client.sessionRoutes.get(sessionId);
    if (!route) {
      throw new RelayRpcError("DEBUGGER_DETACHED", `Unknown or detached CDP session: ${sessionId}`);
    }
    if (msg.method === "Target.setAutoAttach") {
      try {
        const normalizedParams = {
          ...msg.params ?? {},
          waitForDebuggerOnStart: false,
          flatten: true
        };
        const result2 = await this.extHub.sendCdpCommand(
          route.tabId,
          "Target.setAutoAttach",
          normalizedParams,
          route.childSessionId
        );
        this.sendResult(client.ws, msg.id, result2 ?? {}, sessionId);
      } catch {
        this.sendResult(client.ws, msg.id, {}, sessionId);
      }
      return;
    }
    if (msg.method === "Browser.close") {
      this.sendResult(client.ws, msg.id, {}, sessionId);
      return;
    }
    const result = await this.extHub.sendCdpCommand(
      route.tabId,
      msg.method,
      msg.params,
      route.childSessionId
    );
    this.sendResult(client.ws, msg.id, result ?? {}, sessionId);
  }
  handleExtensionDebuggerEvent(payload) {
    const { tabId, sessionId: extChildSessionId, method, params } = payload;
    for (const client of this.clients) {
      if (!this.isTabInScope(client, tabId)) continue;
      const rootSessionId = client.rootSessionsByTab.get(tabId);
      if (!rootSessionId && !client.directPageMode) continue;
      if (method === "Target.attachedToTarget" && params && typeof params.sessionId === "string") {
        const childSid = params.sessionId;
        const reverseKey = `${tabId}:${childSid}`;
        const clientChildSid = `pi-c-${client.id}-${tabId}-${childSid}`;
        client.sessionRoutes.set(clientChildSid, { tabId, childSessionId: childSid });
        client.childReverseMap.set(reverseKey, clientChildSid);
        const forwardedParams = { ...params, sessionId: clientChildSid };
        const out = { method, params: forwardedParams };
        if (rootSessionId) {
          out.sessionId = extChildSessionId ? client.childReverseMap.get(`${tabId}:${extChildSessionId}`) ?? rootSessionId : rootSessionId;
        }
        this.sendJson(client.ws, out);
        continue;
      }
      if (method === "Target.detachedFromTarget" && params && typeof params.sessionId === "string") {
        const childSid = params.sessionId;
        const reverseKey = `${tabId}:${childSid}`;
        const clientChildSid = client.childReverseMap.get(reverseKey);
        if (clientChildSid) {
          client.childReverseMap.delete(reverseKey);
          client.sessionRoutes.delete(clientChildSid);
          const out = {
            method,
            params: { ...params, sessionId: clientChildSid }
          };
          if (rootSessionId) out.sessionId = rootSessionId;
          this.sendJson(client.ws, out);
        }
        continue;
      }
      if (extChildSessionId) {
        const clientChildSid = client.childReverseMap.get(`${tabId}:${extChildSessionId}`);
        if (clientChildSid) {
          this.sendJson(client.ws, {
            method,
            params: params ?? {},
            sessionId: clientChildSid
          });
        }
        continue;
      }
      if (rootSessionId) {
        this.sendJson(client.ws, {
          method,
          params: params ?? {},
          sessionId: rootSessionId
        });
      } else if (client.directPageMode && client.scope.kind === "tab" && client.scope.primaryTabId === tabId) {
        this.sendJson(client.ws, {
          method,
          params: params ?? {}
        });
      }
    }
  }
  /**
   * Drop every CDP session route this client holds for `tabId` and release its refcount.
   * Returns the synthetic root sessionId so callers can emit `Target.detachedFromTarget`.
   */
  dropTabSessions(client, tabId) {
    const rootSessionId = client.rootSessionsByTab.get(tabId);
    if (rootSessionId) {
      client.rootSessionsByTab.delete(tabId);
      client.sessionRoutes.delete(rootSessionId);
    }
    for (const [key, childSid] of [...client.childReverseMap.entries()]) {
      if (key.startsWith(`${tabId}:`)) {
        client.childReverseMap.delete(key);
        client.sessionRoutes.delete(childSid);
      }
    }
    this.releaseTabRef(client, tabId);
    return rootSessionId;
  }
  handleExtensionDebuggerDetached(tabId, _reason) {
    for (const client of this.clients) {
      const rootSessionId = this.dropTabSessions(client, tabId);
      if (!rootSessionId) continue;
      this.sendJson(client.ws, {
        method: "Target.detachedFromTarget",
        params: {
          sessionId: rootSessionId,
          targetId: toTargetId(tabId)
        }
      });
    }
  }
  /**
   * Single exit path for a socket that lost its authorization: 4403 plus the documented
   * `Authorization revoked: <reason>` wording. The client leaves the routing set first, so
   * nothing can be forwarded to it between the decision and the socket actually closing.
   */
  closeUnauthorized(client, reason) {
    this.cleanupClient(client);
    if (client.ws.readyState === 1) {
      client.ws.close(4403, `Authorization revoked: ${reason}`);
    }
  }
  /**
   * The tab lost its authorization (detached, closed, restricted, grant expired, extension
   * gone). Sessions riding on it are dropped, the tab leaves every tab-scoped scope, and the
   * primary tab's socket is closed with 4403 because the whole connection was authorized for
   * that tab. A revoked popup only shrinks the scope so the primary tab's session keeps working.
   *
   * Discovery routes a restricted tab through this same path, so a tab observed as forbidden
   * can never stay inside a scope even if the revocation event itself were missed.
   */
  handleAuthorizationRevoked(tabId, reason) {
    for (const client of [...this.clients]) {
      client.announcedTargets.delete(tabId);
      if (!this.isTabInScope(client, tabId)) continue;
      const rootSessionId = this.dropTabSessions(client, tabId);
      if (rootSessionId) {
        this.sendJson(client.ws, {
          method: "Target.detachedFromTarget",
          params: { sessionId: rootSessionId, targetId: toTargetId(tabId) }
        });
      }
      if (client.scope.kind !== "tab") continue;
      if (client.scope.primaryTabId === tabId) {
        this.closeUnauthorized(client, reason);
      } else {
        client.scope.allowedTabIds.delete(tabId);
      }
    }
  }
  handleTabCreated(tab) {
    this.handleTabDiscovered(tab);
  }
  handleTabUpdated(tab) {
    this.handleTabDiscovered(tab);
  }
  /**
   * The only place a tab-scoped client gains a new tab: a popup opened by a tab that is
   * already in scope. Restricted pages, tabs without a known opener and tabs that are
   * already enrolled all fall through, so lifecycle events cannot widen the scope.
   */
  enrollPopupTarget(client, tab) {
    if (client.scope.kind !== "tab") return false;
    if (client.scope.allowedTabIds.has(tab.tabId)) return false;
    if (tab.restricted) return false;
    if (typeof tab.openerTabId !== "number") return false;
    if (!client.scope.allowedTabIds.has(tab.openerTabId)) return false;
    client.scope.allowedTabIds.add(tab.tabId);
    return true;
  }
  /**
   * Single discovery path for tabCreated and tabUpdated: enroll a popup if the rules allow
   * it, announce it once, auto-attach it when the client asked for that, and report later
   * changes as Target.targetInfoChanged.
   */
  handleTabDiscovered(tab) {
    if (tab.restricted) {
      this.handleAuthorizationRevoked(tab.tabId, "TAB_RESTRICTED");
      return;
    }
    const info = toCdpTargetInfo(tab);
    const signature = JSON.stringify(info);
    for (const client of this.clients) {
      this.enrollPopupTarget(client, tab);
      if (!this.isTabInScope(client, tab.tabId)) continue;
      const announced = client.announcedTargets.get(tab.tabId);
      if (announced === void 0) {
        client.announcedTargets.set(tab.tabId, signature);
        if (client.discoverTargets) {
          this.sendJson(client.ws, {
            method: "Target.targetCreated",
            params: { targetInfo: info }
          });
        }
        if (client.autoAttach && !client.rootSessionsByTab.has(tab.tabId)) {
          void this.attachTabForClient(client, tab.tabId, true).catch(() => {
          });
        }
        continue;
      }
      if (announced === signature) continue;
      client.announcedTargets.set(tab.tabId, signature);
      if (!client.discoverTargets) continue;
      this.sendJson(client.ws, {
        method: "Target.targetInfoChanged",
        params: { targetInfo: info }
      });
    }
  }
  handleTabRemoved(tabId) {
    const targetId = toTargetId(tabId);
    for (const client of this.clients) {
      client.announcedTargets.delete(tabId);
      if (!this.isTabInScope(client, tabId)) continue;
      const rootSessionId = client.rootSessionsByTab.get(tabId);
      if (rootSessionId) {
        client.rootSessionsByTab.delete(tabId);
        client.sessionRoutes.delete(rootSessionId);
        this.releaseTabRef(client, tabId);
        this.sendJson(client.ws, {
          method: "Target.detachedFromTarget",
          params: { sessionId: rootSessionId, targetId }
        });
      }
      if (client.discoverTargets) {
        this.sendJson(client.ws, {
          method: "Target.targetDestroyed",
          params: { targetId }
        });
      }
    }
  }
};

// src/server.ts
function sendJsonResponse(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(payload);
}
async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 1024 * 1024) {
      throw new RelayRpcError("INTERNAL_ERROR", "Request body too large");
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}
function rejectUpgrade(socket, status, message) {
  socket.write(
    `HTTP/1.1 ${status} ${message}\r
Connection: close\r
Content-Type: text/plain\r
\r
${message}`
  );
  socket.destroy();
}
function errorStatusCode(err) {
  if (err instanceof RelayRpcError) {
    switch (err.code) {
      case "UNAUTHORIZED":
        return 401;
      case "TAB_NOT_FOUND":
        return 404;
      case "TAB_RESTRICTED":
      case "TAB_NOT_ALLOWED":
        return 403;
      case "DEBUGGER_CONFLICT":
        return 409;
      case "EXTENSION_DISCONNECTED":
        return 503;
      case "TIMEOUT":
        return 504;
      default:
        return 500;
    }
  }
  return 500;
}
async function createRelayServer(options) {
  const host = normalizeRelayHost(options.host);
  const requestedPort = options.port ?? DEFAULT_RELAY_PORT;
  const token = options.token;
  const startedAt = Date.now();
  const extHub = new ExtHub({
    host,
    port: requestedPort,
    rpcTimeoutMs: options.rpcTimeoutMs,
    heartbeatIntervalMs: options.heartbeatIntervalMs,
    heartbeatTimeoutMs: options.heartbeatTimeoutMs,
    idleCheckIntervalMs: options.idleCheckIntervalMs,
    capTokenTtlMs: options.capTokenTtlMs
  });
  const cdpRouter = new CdpRouter(extHub);
  const eventClients = /* @__PURE__ */ new Set();
  const broadcastEvent = (ev) => {
    const raw = JSON.stringify(ev);
    for (const ws of eventClients) {
      if (ws.readyState === 1) {
        ws.send(raw);
      }
    }
  };
  extHub.on("tabsChanged", (tabs) => {
    broadcastEvent({ type: "tabs", tabs });
  });
  extHub.on("tabRemoved", (tabId) => {
    broadcastEvent({ type: "tab.removed", tabId });
  });
  extHub.on("statusChanged", () => {
    broadcastEvent({ type: "status", status: extHub.getStatus() });
  });
  extHub.on("debuggerDetached", ({ tabId, reason }) => {
    broadcastEvent({ type: "debugger.detached", tabId, reason });
  });
  const wss = new import_websocket_server.default({ noServer: true });
  let boundPort = requestedPort;
  const formatJsonListEntry = (tab, wsUrl) => ({
    id: toTargetId(tab.tabId),
    type: "page",
    title: tab.title,
    url: tab.url,
    description: "",
    devtoolsFrontendUrl: "",
    webSocketDebuggerUrl: wsUrl
  });
  const server = http.createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", `http://${host}:${boundPort}`);
    const pathname = url.pathname;
    try {
      if (method === "GET" && pathname === "/health") {
        const status = extHub.getStatus();
        sendJsonResponse(res, 200, {
          ok: true,
          version: PROTOCOL_VERSION,
          startedAt,
          pid: status.pid,
          port: boundPort,
          extensionConnected: status.extensionConnected,
          tabCount: status.tabCount
        });
        return;
      }
      const scopedHttpMatch = pathname.match(
        /^\/cdp\/(?:([^/]+)\/)?tab\/(\d+)\/(json(?:\/version|\/list)?)$/
      );
      if (method === "GET" && scopedHttpMatch) {
        const pathToken = scopedHttpMatch[1];
        const tabId = Number.parseInt(scopedHttpMatch[2], 10);
        const sub = scopedHttpMatch[3];
        const auth = validateCdpRequest(
          req,
          url,
          token,
          pathToken,
          (provided) => extHub.verifyTabCapToken(provided, tabId)
        );
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }
        const effectiveToken = pathToken ?? extHub.issueTabCapToken(tabId).token;
        const wsUrl = buildScopedCdpUrl(host, boundPort, effectiveToken, tabId);
        const versionInfo = extHub.getBrowserVersionInfo();
        if (sub === "json/version") {
          sendJsonResponse(res, 200, {
            Browser: versionInfo.product,
            "Protocol-Version": "1.3",
            "User-Agent": versionInfo.userAgent,
            "V8-Version": "14.0",
            "WebKit-Version": "537.36",
            webSocketDebuggerUrl: wsUrl
          });
          return;
        }
        const tab = extHub.getTab(tabId);
        sendJsonResponse(res, 200, tab ? [formatJsonListEntry(tab, wsUrl)] : []);
        return;
      }
      if (method === "GET" && (pathname === "/json/version" || pathname === "/json/list" || pathname === "/json")) {
        const auth = validateCdpRequest(req, url, token);
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }
        const versionInfo = extHub.getBrowserVersionInfo();
        if (pathname === "/json/version") {
          sendJsonResponse(res, 200, {
            Browser: versionInfo.product,
            "Protocol-Version": "1.3",
            "User-Agent": versionInfo.userAgent,
            webSocketDebuggerUrl: `ws://${host}:${boundPort}/cdp/${encodeURIComponent(token)}/all`
          });
          return;
        }
        const entries = extHub.getTabs().filter((t) => !t.restricted).map((t) => formatJsonListEntry(t, buildScopedCdpUrl(host, boundPort, token, t.tabId)));
        sendJsonResponse(res, 200, entries);
        return;
      }
      if (pathname.startsWith("/api/")) {
        const auth = validateApiRequest(req, url, token);
        if (!auth.ok) {
          sendJsonResponse(res, 401, { error: auth.reason });
          return;
        }
        if (method === "POST" && pathname === "/api/shutdown") {
          sendJsonResponse(res, 200, { ok: true, shuttingDown: true, pid: process.pid });
          if (options.onShutdownRequested) {
            setImmediate(() => options.onShutdownRequested());
          }
          return;
        }
        if (method === "GET" && pathname === "/api/status") {
          sendJsonResponse(res, 200, extHub.getStatus());
          return;
        }
        if (method === "GET" && pathname === "/api/tabs") {
          sendJsonResponse(res, 200, {
            tabs: extHub.getTabs(),
            status: extHub.getStatus()
          });
          return;
        }
        if (method === "POST" && pathname === "/api/tabs/detach-all") {
          const detached = await extHub.detachAll();
          sendJsonResponse(res, 200, { ok: true, detached });
          return;
        }
        if (method === "POST" && pathname === "/api/tabs/create") {
          const body = await readJsonBody(req);
          const tab = await extHub.createTab(
            typeof body.url === "string" ? body.url : void 0,
            Boolean(body.active)
          );
          sendJsonResponse(res, 200, { ok: true, tab });
          return;
        }
        const tabActionMatch = pathname.match(/^\/api\/tabs\/(\d+)\/(attach|detach|activate|close)$/);
        if (method === "POST" && tabActionMatch) {
          const tabId = Number.parseInt(tabActionMatch[1], 10);
          const action = tabActionMatch[2];
          if (action === "attach") {
            const targetInfo = await extHub.ensureAttached(tabId);
            const cap = extHub.issueTabCapToken(tabId);
            sendJsonResponse(res, 200, {
              ok: true,
              tab: extHub.getTab(tabId),
              targetInfo,
              cdpToken: cap.token,
              cdpTokenExpiresAt: cap.expiresAt,
              cdpUrl: buildScopedCdpUrl(host, boundPort, cap.token, tabId)
            });
            return;
          }
          if (action === "detach") {
            const detached = await extHub.detachTab(tabId);
            sendJsonResponse(res, 200, { ok: true, detached });
            return;
          }
          if (action === "activate") {
            const tab = await extHub.activateTab(tabId);
            sendJsonResponse(res, 200, { ok: true, tab });
            return;
          }
          if (action === "close") {
            const closed = await extHub.closeTab(tabId);
            sendJsonResponse(res, 200, { ok: true, closed });
            return;
          }
        }
      }
      sendJsonResponse(res, 404, { error: "Not found" });
    } catch (err) {
      const code = err instanceof RelayRpcError ? err.code : "INTERNAL_ERROR";
      const message = err instanceof Error ? err.message : String(err);
      sendJsonResponse(res, errorStatusCode(err), { ok: false, errorCode: code, error: message });
    }
  });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", `http://${host}:${boundPort}`);
    const pathname = url.pathname;
    if (pathname === "/ext") {
      const auth = validateExtensionUpgrade(req, url, token, {
        allowTestOrigin: options.allowTestOrigin,
        allowedExtensionId: options.allowedExtensionId
      });
      if (!auth.ok) {
        rejectUpgrade(socket, 403, auth.reason ?? "Forbidden");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        extHub.handleExtensionConnection(ws);
      });
      return;
    }
    if (pathname === "/api/events") {
      const auth = validateApiRequest(req, url, token);
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        eventClients.add(ws);
        ws.send(JSON.stringify({ type: "status", status: extHub.getStatus() }));
        ws.send(JSON.stringify({ type: "tabs", tabs: extHub.getTabs() }));
        ws.on("close", () => {
          eventClients.delete(ws);
        });
        ws.on("error", () => {
          eventClients.delete(ws);
        });
      });
      return;
    }
    const scopedMatch = pathname.match(/^\/cdp\/(?:([^/]+)\/)?tab\/(\d+)\/?$/);
    if (scopedMatch) {
      const pathToken = scopedMatch[1];
      const tabId = Number.parseInt(scopedMatch[2], 10);
      const auth = validateCdpRequest(
        req,
        url,
        token,
        pathToken,
        (provided) => extHub.verifyTabCapToken(provided, tabId)
      );
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      const presentedToken = pathToken ?? extractBearerToken(req) ?? url.searchParams.get("token") ?? void 0;
      const scope = {
        kind: "tab",
        primaryTabId: tabId,
        allowedTabIds: /* @__PURE__ */ new Set([tabId]),
        grantToken: isCapabilityToken(presentedToken) ? presentedToken : void 0
      };
      wss.handleUpgrade(req, socket, head, (ws) => {
        cdpRouter.handleConnection(ws, scope);
      });
      return;
    }
    const globalMatch = pathname.match(/^\/cdp\/(?:([^/]+)\/)?all\/?$/);
    if (globalMatch) {
      const pathToken = globalMatch[1];
      const auth = validateCdpRequest(req, url, token, pathToken);
      if (!auth.ok) {
        rejectUpgrade(socket, 401, auth.reason ?? "Unauthorized");
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        cdpRouter.handleConnection(ws, { kind: "all" });
      });
      return;
    }
    rejectUpgrade(socket, 404, "Not Found");
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => {
      server.off("error", reject);
      const addr = server.address();
      if (addr) {
        boundPort = addr.port;
        extHub.setBoundPort(boundPort);
      }
      resolve();
    });
  });
  return {
    host,
    port: boundPort,
    token,
    extHub,
    cdpRouter,
    async close() {
      extHub.dispose();
      for (const ws of eventClients) {
        try {
          ws.close(1001, "Relay shutting down");
        } catch {
        }
      }
      eventClients.clear();
      await new Promise((resolve) => {
        wss.close(() => {
          server.close(() => resolve());
        });
      });
    }
  };
}

// src/cli.ts
function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) {
      result.port = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (arg === "--host" && argv[i + 1]) {
      result.host = argv[i + 1];
      i += 1;
    } else if (arg === "--config" && argv[i + 1]) {
      result.configPath = argv[i + 1];
      i += 1;
    } else if (arg === "--quiet") {
      result.quiet = true;
    }
  }
  return result;
}
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const configPath = args.configPath ?? getDefaultRelayConfigPath();
  const config = ensureRelayConfig({
    configPath,
    port: args.port,
    host: args.host
  });
  let closing = false;
  let relayRef = null;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      await relayRef?.close();
    } finally {
      process.exit(0);
    }
  };
  const relay = await createRelayServer({
    host: config.host,
    port: config.port,
    token: config.token,
    onShutdownRequested: () => {
      void shutdown();
    }
  });
  relayRef = relay;
  writeRelayConfig(
    {
      ...config,
      port: relay.port,
      pid: process.pid,
      updatedAt: Date.now()
    },
    configPath
  );
  if (!args.quiet) {
    console.log(
      `[pi-browser-relay] listening on http://${relay.host}:${relay.port} (pid=${process.pid}, config=${configPath})`
    );
  }
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}
main().catch((err) => {
  console.error("[pi-browser-relay] fatal:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
