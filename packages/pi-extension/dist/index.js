import { createRequire as __piCreateRequire } from "node:module"; const require = __piCreateRequire(import.meta.url);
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
    var EventEmitter = __require("events");
    var https = __require("https");
    var http = __require("http");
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
    var WebSocket2 = class _WebSocket extends EventEmitter {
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
      const request = isSecure ? https.request : http.request;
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
    var EventEmitter = __require("events");
    var http = __require("http");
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
    var WebSocketServer2 = class extends EventEmitter {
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
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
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
      message = message || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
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

// src/index.ts
import crypto2 from "node:crypto";
import { spawn as spawn3 } from "node:child_process";
import path4 from "node:path";
import { fuzzyFilter } from "@earendil-works/pi-tui";

// ../protocol/dist/types.js
var DEFAULT_RELAY_PORT = 19222;
var DEFAULT_RELAY_HOST = "127.0.0.1";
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
var ACTIVE_TAB_TOKEN = "$tab:active";
function formatTabSlug(url, title) {
  const maxLen = 28;
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        let host = parsed.host.toLowerCase();
        if (host.startsWith("www.")) {
          host = host.slice(4);
        }
        const sanitizedHost = host.replace(/[^a-zA-Z0-9._:-]/g, "");
        if (sanitizedHost) {
          return sanitizedHost.slice(0, maxLen);
        }
      } else if (parsed.protocol === "file:") {
        const parts = parsed.pathname.split("/").filter(Boolean);
        const last = parts[parts.length - 1] ?? "file";
        const sanitized = decodeURIComponent(last).replace(/[^a-zA-Z0-9._-]/g, "-");
        if (sanitized) {
          return sanitized.slice(0, maxLen);
        }
      }
    } catch {
    }
  }
  if (title) {
    const sanitized = title.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-zA-Z0-9._-]/g, "");
    if (sanitized) {
      return sanitized.slice(0, maxLen);
    }
  }
  return "tab";
}
function formatTabToken(tab) {
  const slug = formatTabSlug(tab.url, tab.title);
  return `$tab:${tab.tabId}(${slug})`;
}
function parseTabMentions(text) {
  const results = [];
  const regex = /(?<![A-Za-z0-9_\\])\$tab:(active|\d+)(?:\(([^)\s]*)\))?/g;
  for (const match of text.matchAll(regex)) {
    const raw = match[0];
    const target = match[1];
    const label = match[2];
    const start = match.index ?? 0;
    const end = start + raw.length;
    if (!target)
      continue;
    if (target === "active") {
      results.push({ raw, kind: "active", label, start, end });
    } else {
      const tabId = Number.parseInt(target, 10);
      if (Number.isFinite(tabId) && tabId > 0) {
        results.push({ raw, kind: "id", tabId, label, start, end });
      }
    }
  }
  return results;
}
function extractDollarCompletionToken(textBeforeCursor, options) {
  const boundaryClass = options?.allowAfterCjk ? "(?:^|[\\s\uFF0C\u3002\uFF0E\uFF1A\uFF1B\uFF01\uFF1F\uFF08\uFF09\uFF3B\uFF3D\uFF5B\uFF5D\u201C\u201D\u2018\u2019\u2026\u2014(\\[{<`\\p{Script=Han}])" : "(?:^|[\\s\uFF0C\u3002\uFF0E\uFF1A\uFF1B\uFF01\uFF1F\uFF08\uFF09\uFF3B\uFF3D\uFF5B\uFF5D\u201C\u201D\u2018\u2019\u2026\u2014(\\[{<`])";
  const pattern = new RegExp(`${boundaryClass}(\\$([^\\s$]*))$`, "u");
  const match = textBeforeCursor.match(pattern);
  if (!match) {
    return null;
  }
  const prefix = match[1];
  const query = match[2] ?? "";
  if (!prefix) {
    return null;
  }
  if (/^\$tab:\d+\([^)]*\)$/.test(prefix)) {
    return null;
  }
  if (query.startsWith("{") || /^[A-Z][A-Z0-9_]{1,}$/.test(query)) {
    return null;
  }
  return { prefix, query };
}
function buildScopedCdpUrl(host, port, token, tabId) {
  return `ws://${host}:${port}/cdp/${encodeURIComponent(token)}/tab/${tabId}`;
}
function buildSessionName(tabId, sessionKey) {
  return sessionKey ? `pi-tab-${sessionKey}-${tabId}` : `pi-tab-${tabId}`;
}
function buildAgentBrowserPrefix(host, port, token, tabId, sessionKey) {
  const cdpUrl = buildScopedCdpUrl(host, port, token, tabId);
  const session = buildSessionName(tabId, sessionKey);
  return `agent-browser --cdp ${cdpUrl} --session ${session}`;
}
function extractTabIdsFromCommand(command) {
  const ids = /* @__PURE__ */ new Set();
  const regex = /\/cdp\/(?:[^/\s]+\/)?tab\/(\d+)\b/g;
  for (const match of command.matchAll(regex)) {
    const rawId = match[1];
    if (!rawId)
      continue;
    const id = Number.parseInt(rawId, 10);
    if (Number.isFinite(id) && id > 0) {
      ids.add(id);
    }
  }
  return [...ids];
}

// src/autocomplete.ts
var MAX_SUGGESTIONS = 20;
function truncate(text, maxLen) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1))}\u2026`;
}
function defaultFuzzyFilter(items, query, getText) {
  const needle = query.toLowerCase();
  const scored = [];
  for (const item of items) {
    const hay = getText(item).toLowerCase();
    const directIdx = hay.indexOf(needle);
    if (directIdx !== -1) {
      scored.push({ item, score: 1e3 - directIdx });
      continue;
    }
    let qi = 0;
    for (let i = 0; i < hay.length && qi < needle.length; i += 1) {
      if (hay[i] === needle[qi]) qi += 1;
    }
    if (qi === needle.length) {
      scored.push({ item, score: 100 });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}
function formatTabAutocompleteItem(tab) {
  const token = formatTabToken(tab);
  const slug = formatTabSlug(tab.url, tab.title);
  const markers = `${tab.attached ? "\u25CF " : ""}${tab.active ? "\u2605 " : ""}`;
  const titlePart = truncate(tab.title || "(untitled)", 42);
  const urlPart = truncate(tab.url || "", 54);
  return {
    value: token,
    label: `${markers}$tab:${tab.tabId}(${slug})`,
    description: urlPart ? `${titlePart} \u2014 ${urlPart}` : titlePart
  };
}
function filterTabSuggestions(source, query) {
  const authMode = source.getAuthMode();
  const eligible = source.getTabs().filter((tab) => !tab.restricted && (authMode === "on-demand" || tab.allowed));
  if (eligible.length === 0) {
    return [];
  }
  const normalizedQuery = query.toLowerCase().startsWith("tab:") ? query.slice(4) : query;
  const trimmed = normalizedQuery.trim();
  const activeTab = source.getActiveTab();
  const items = [];
  const shouldIncludeActiveAlias = activeTab !== void 0 && !activeTab.restricted && (authMode === "on-demand" || activeTab.allowed) && (!trimmed || "active".startsWith(trimmed.toLowerCase()));
  if (shouldIncludeActiveAlias && activeTab) {
    items.push({
      value: ACTIVE_TAB_TOKEN,
      label: `\u2605 ${ACTIVE_TAB_TOKEN}`,
      description: `\u5F53\u524D\u6FC0\u6D3B\u6807\u7B7E\u9875 (#${activeTab.tabId}) \u2014 ${truncate(activeTab.title || activeTab.url, 46)}`
    });
  }
  const baseSorted = [...eligible].sort((a, b) => {
    const mruA = source.getLastUsedAt?.(a.tabId) ?? 0;
    const mruB = source.getLastUsedAt?.(b.tabId) ?? 0;
    if (mruA !== mruB) return mruB - mruA;
    if (a.attached !== b.attached) return a.attached ? -1 : 1;
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.windowId !== b.windowId) return a.windowId - b.windowId;
    return a.index - b.index;
  });
  if (!trimmed) {
    items.push(...baseSorted.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
    return items;
  }
  if (/^\d+$/.test(trimmed)) {
    const idMatches = baseSorted.filter((tab) => String(tab.tabId).startsWith(trimmed));
    if (idMatches.length > 0) {
      items.push(...idMatches.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
      return items;
    }
  }
  const filterFn = source.fuzzyFilter ?? defaultFuzzyFilter;
  const matched = filterFn(baseSorted, trimmed, (tab) => {
    const slug = formatTabSlug(tab.url, tab.title);
    return `${tab.tabId} ${slug} ${tab.title} ${tab.url}`;
  });
  items.push(...matched.slice(0, MAX_SUGGESTIONS - items.length).map(formatTabAutocompleteItem));
  return items;
}
function createBrowserTabAutocompleteProvider(current, source) {
  const mergedTriggers = [.../* @__PURE__ */ new Set([...current.triggerCharacters ?? [], "$"])];
  return {
    triggerCharacters: mergedTriggers,
    async getSuggestions(lines, cursorLine, cursorCol, options) {
      if (source.isEnabled && !source.isEnabled()) {
        return current.getSuggestions(lines, cursorLine, cursorCol, options);
      }
      const currentLine = lines[cursorLine] ?? "";
      const textBeforeCursor = currentLine.slice(0, cursorCol);
      const token = extractDollarCompletionToken(textBeforeCursor, { allowAfterCjk: true });
      if (!token) {
        return current.getSuggestions(lines, cursorLine, cursorCol, options);
      }
      if (options.signal.aborted) {
        return null;
      }
      const items = filterTabSuggestions(source, token.query);
      if (items.length === 0) {
        return null;
      }
      return {
        items,
        prefix: token.prefix
      };
    },
    applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
      if ((!source.isEnabled || source.isEnabled()) && prefix.startsWith("$") && item.value.startsWith("$tab:")) {
        const currentLine = lines[cursorLine] ?? "";
        const beforePrefix = currentLine.slice(0, Math.max(0, cursorCol - prefix.length));
        const afterCursor = currentLine.slice(cursorCol);
        const needsSpace = afterCursor.length === 0 || !/^\s/.test(afterCursor);
        const suffix = needsSpace ? " " : "";
        const nextLine = `${beforePrefix}${item.value}${suffix}${afterCursor}`;
        const nextLines = [...lines];
        nextLines[cursorLine] = nextLine;
        return {
          lines: nextLines,
          cursorLine,
          cursorCol: beforePrefix.length + item.value.length + suffix.length
        };
      }
      return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
    },
    shouldTriggerFileCompletion(lines, cursorLine, cursorCol) {
      return current.shouldTriggerFileCompletion?.(lines, cursorLine, cursorCol) ?? true;
    }
  };
}

// src/commands.ts
import { spawn } from "node:child_process";

// src/status-ui.ts
import fs from "node:fs";
import path from "node:path";
var VALID_STATUS_POSITIONS = [
  "bottom-left",
  "bottom-right",
  "top-left",
  "top-right",
  "hidden"
];
var SEGMENT_KEY = "pi-browser-tabs:status";
var FALLBACK_STATUS_KEY = "browser-tabs";
var FALLBACK_DELAY_MS = 200;
function toOpenTuiPosition(pos) {
  switch (pos) {
    case "bottom-left":
      return { after: "model" };
    case "bottom-right":
      return { row: 2, side: "right", edge: "end" };
    case "top-left":
      return { row: 1, side: "left", edge: "end" };
    case "top-right":
      return { row: 1, side: "right", edge: "start" };
  }
}
function formatInlineStatus(status, relayReachable) {
  if (!relayReachable) {
    return {
      text: "\x1B[90m\u25CB Chrome\x1B[0m",
      compactText: "\x1B[90m\u25CB\x1B[0m"
    };
  }
  if (!status?.extensionConnected) {
    return {
      text: "\x1B[33m\u25CB Chrome\x1B[0m",
      compactText: "\x1B[33m\u25CB\x1B[0m"
    };
  }
  const attached = status.attachedTabIds.length;
  if (attached > 0) {
    return {
      text: `\x1B[36m\u25CF\x1B[0m Chrome ${status.tabCount} (\x1B[36m${attached}\x1B[0m)`,
      compactText: `\x1B[36m\u25CF\x1B[0m ${status.tabCount}/${attached}`
    };
  }
  return {
    text: `\x1B[32m\u25CF\x1B[0m Chrome ${status.tabCount}`,
    compactText: `\x1B[32m\u25CF\x1B[0m ${status.tabCount}`
  };
}
function loadStatusPosition(uiConfigPath) {
  try {
    const raw = JSON.parse(fs.readFileSync(uiConfigPath, "utf8"));
    if (typeof raw.position === "string" && VALID_STATUS_POSITIONS.includes(raw.position)) {
      return raw.position;
    }
  } catch {
  }
  return "bottom-left";
}
function saveStatusPosition(uiConfigPath, position) {
  try {
    fs.mkdirSync(path.dirname(uiConfigPath), { recursive: true, mode: 448 });
    fs.writeFileSync(uiConfigPath, `${JSON.stringify({ position }, null, 2)}
`, "utf8");
  } catch {
  }
}
function createBrowserStatusController(pi, uiConfigPath, options) {
  let ctx;
  let openTuiLifecycle;
  let fallbackReady = false;
  let fallbackTimer;
  let position = loadStatusPosition(uiConfigPath);
  let enabled = options?.enabled ?? true;
  let hasRendered = false;
  let lastStatus = null;
  let lastReachable = false;
  const clearFallbackTimer = () => {
    if (fallbackTimer !== void 0) {
      clearTimeout(fallbackTimer);
      fallbackTimer = void 0;
    }
  };
  const clearRendered = (targetCtx = ctx, targetLifecycle = openTuiLifecycle) => {
    if (targetLifecycle !== void 0) {
      pi.events.emit("open-tui:footer:remove", {
        key: SEGMENT_KEY,
        lifecycle: targetLifecycle
      });
    }
    targetCtx?.ui.setStatus(FALLBACK_STATUS_KEY, void 0);
    hasRendered = false;
  };
  const publish = () => {
    if (!ctx?.hasUI) return;
    if (!enabled) {
      if (hasRendered) {
        clearRendered();
      }
      return;
    }
    if (position === "hidden") {
      clearRendered();
      return;
    }
    const { text, compactText } = formatInlineStatus(lastStatus, lastReachable);
    if (openTuiLifecycle !== void 0) {
      ctx.ui.setStatus(FALLBACK_STATUS_KEY, void 0);
      pi.events.emit("open-tui:footer:set", {
        lifecycle: openTuiLifecycle,
        key: SEGMENT_KEY,
        position: toOpenTuiPosition(position),
        text,
        compactText,
        order: 20,
        priority: -1
      });
      hasRendered = true;
      return;
    }
    if (!fallbackReady) {
      return;
    }
    ctx.ui.setStatus(FALLBACK_STATUS_KEY, text);
    hasRendered = true;
  };
  pi.events.on("open-tui:footer:state", (data) => {
    if (!ctx || data === null || typeof data !== "object" || !("available" in data)) return;
    const record = data;
    if (record.available === true && typeof record.lifecycle === "string" && record.lifecycle.length > 0) {
      if (openTuiLifecycle === record.lifecycle) return;
      openTuiLifecycle = record.lifecycle;
      clearFallbackTimer();
      fallbackReady = false;
      publish();
    } else if (record.available === false) {
      if (openTuiLifecycle === void 0) return;
      openTuiLifecycle = void 0;
      fallbackReady = true;
      publish();
    }
  });
  return {
    bindSession(nextCtx) {
      ctx = nextCtx;
      if (!nextCtx.hasUI || nextCtx.mode !== "tui") return;
      fallbackReady = false;
      clearFallbackTimer();
      pi.events.emit("open-tui:footer:query", void 0);
      if (openTuiLifecycle === void 0) {
        fallbackTimer = setTimeout(() => {
          fallbackTimer = void 0;
          fallbackReady = true;
          publish();
        }, FALLBACK_DELAY_MS);
        fallbackTimer.unref();
      } else {
        publish();
      }
    },
    update(status, relayReachable) {
      lastStatus = status;
      lastReachable = relayReachable;
      publish();
    },
    isEnabled() {
      return enabled;
    },
    setEnabled(next) {
      if (enabled === next) {
        if (enabled) publish();
        return;
      }
      enabled = next;
      publish();
    },
    getPosition() {
      return position;
    },
    setPosition(next) {
      position = next;
      saveStatusPosition(uiConfigPath, next);
      publish();
    },
    isUsingOpenTui() {
      return openTuiLifecycle !== void 0;
    },
    dispose() {
      clearFallbackTimer();
      const prevCtx = ctx;
      const prevLifecycle = openTuiLifecycle;
      ctx = void 0;
      openTuiLifecycle = void 0;
      fallbackReady = false;
      clearRendered(prevCtx, prevLifecycle);
    }
  };
}

// src/commands.ts
function copyToClipboard(text) {
  return new Promise((resolve) => {
    const candidates = process.platform === "win32" ? [{ cmd: "clip", args: [] }] : process.platform === "darwin" ? [{ cmd: "pbcopy", args: [] }] : [
      { cmd: "wl-copy", args: [] },
      { cmd: "xclip", args: ["-selection", "clipboard"] },
      { cmd: "xsel", args: ["--clipboard", "--input"] }
    ];
    const tryNext = (index) => {
      const entry = candidates[index];
      if (!entry) {
        resolve(false);
        return;
      }
      try {
        const child = spawn(entry.cmd, entry.args, {
          stdio: ["pipe", "ignore", "ignore"],
          windowsHide: true
        });
        child.once("error", () => tryNext(index + 1));
        child.once("close", (code) => {
          if (code === 0) resolve(true);
          else tryNext(index + 1);
        });
        child.stdin.end(text, "utf8");
      } catch {
        tryNext(index + 1);
      }
    };
    tryNext(0);
  });
}
var SUBCOMMANDS = [
  { value: "on", label: "on", description: "\u5F00\u542F\u5F53\u524D\u4F1A\u8BDD\u7684 Chrome \u6807\u7B7E\u9875\u6865\u63A5\u4E0E $ \u8865\u5168" },
  { value: "off", label: "off", description: "\u5173\u95ED\u5F53\u524D\u4F1A\u8BDD\u7684 Chrome \u6807\u7B7E\u9875\u6865\u63A5\u4E0E\u72B6\u6001\u6307\u793A" },
  { value: "status", label: "status", description: "\u67E5\u770B\u5F00\u542F\u72B6\u6001\u3001Relay\u3001Chrome \u6269\u5C55\u4E0E agent-browser \u72B6\u6001" },
  { value: "tabs", label: "tabs", description: "\u5217\u51FA\u5F53\u524D Chrome \u6807\u7B7E\u9875\u5E76\u53EF\u9009\u63D2\u5165\u5230\u8F93\u5165\u6846" },
  { value: "token", label: "token", description: "\u663E\u793A\u914D\u5BF9\u7AEF\u53E3\u4E0E Relay Token\uFF08\u4F9B Chrome \u6269\u5C55\u4F7F\u7528\uFF09" },
  { value: "ui", label: "ui", description: "\u5207\u6362\u72B6\u6001\u663E\u793A\u4F4D\u7F6E\uFF1Abottom-left | bottom-right | top-left | top-right | hidden" },
  { value: "attach", label: "attach", description: "\u624B\u52A8\u6302\u8F7D\u6307\u5B9A tabId\uFF1A/browser attach <tabId>" },
  { value: "detach", label: "detach", description: "\u91CA\u653E\u8C03\u8BD5\u6302\u8F7D\uFF1A/browser detach [tabId|all]" },
  { value: "rotate-token", label: "rotate-token", description: "\u8F6E\u6362\u65B0\u7684 Relay Token\uFF08\u9700\u540C\u6B65\u66F4\u65B0 Chrome \u6269\u5C55\uFF09" },
  { value: "restart", label: "restart", description: "\u91CD\u65B0\u68C0\u6D4B\u5E76\u8FDE\u63A5\u672C\u5730 Relay" }
];
var UI_POSITION_LABELS = {
  "bottom-left": "bottom-left \u2014 \u8F93\u5165\u6846\u4E0B\u8FB9\u6846\u5DE6\u4FA7\uFF08\u7D27\u8DDF\u6A21\u578B / mcp\uFF0C\u4E0D\u989D\u5916\u5360\u884C\uFF09",
  "bottom-right": "bottom-right \u2014 \u8F93\u5165\u6846\u4E0B\u8FB9\u6846\u53F3\u4FA7",
  "top-left": "top-left \u2014 \u8F93\u5165\u6846\u4E0A\u8FB9\u6846\u5DE6\u4FA7",
  "top-right": "top-right \u2014 \u8F93\u5165\u6846\u4E0A\u8FB9\u6846\u53F3\u4FA7",
  hidden: "hidden \u2014 \u5B8C\u5168\u9690\u85CF\u72B6\u6001\u6307\u793A\uFF08\u4EC5\u901A\u8FC7 /browser status \u67E5\u770B\uFF09"
};
function registerBrowserCommand({
  pi,
  relayClient,
  checkAgentBrowser,
  statusUi,
  session
}) {
  const notifyDetailedStatus = async (ctx, header) => {
    const reachable = await relayClient.ensureRelayRunning();
    if (reachable) {
      await relayClient.refreshTabs().catch(() => {
      });
    }
    const status = relayClient.getStatus();
    statusUi.update(status, reachable);
    const cfg = relayClient.getConfig();
    const ab = await checkAgentBrowser();
    const lines = [
      ...header ? [header] : [],
      `Relay:          ${reachable ? `\u5728\u7EBF (${cfg.host}:${cfg.port}, pid=${status?.pid ?? "?"})` : `\u79BB\u7EBF (${cfg.host}:${cfg.port})`}`,
      `Chrome \u6269\u5C55:    ${status?.extensionConnected ? `\u5DF2\u8FDE\u63A5 (${status.extensionId ?? "unknown"})` : "\u672A\u8FDE\u63A5\uFF08\u6267\u884C /browser token \u67E5\u770B\u914D\u5BF9\u7801\uFF09"}`,
      `\u6388\u6743\u6A21\u5F0F:       ${status?.authMode ?? "unknown"} (\u7A7A\u95F2\u81EA\u52A8\u91CA\u653E: ${status?.idleDetachMinutes ?? 10} \u5206\u949F)`,
      `\u6807\u7B7E\u9875\u7EDF\u8BA1:     \u5171 ${status?.tabCount ?? 0} \u4E2A\uFF0C\u5DF2\u6302\u8F7D ${status?.attachedTabIds.length ?? 0} \u4E2A${status?.attachedTabIds.length ? ` [${status.attachedTabIds.join(", ")}]` : ""}`,
      `agent-browser:  ${ab.installed ? `\u5DF2\u5B89\u88C5 (${ab.version ?? "ok"})` : "\u672A\u68C0\u6D4B\u5230\uFF08\u8BF7\u8FD0\u884C npm i -g agent-browser\uFF09"}`
    ];
    ctx.ui.notify(lines.join("\n"), status?.extensionConnected ? "info" : "warning");
  };
  pi.registerCommand("browser", {
    description: "\u5F00\u542F\u6216\u7BA1\u7406 Chrome \u6269\u5C55\u6865\u63A5\u3001Tab \u6302\u8F7D\u72B6\u6001\u3001\u72B6\u6001\u680F\u4F4D\u7F6E\u4E0E\u914D\u5BF9 Token",
    getArgumentCompletions(argumentPrefix) {
      const trimmed = argumentPrefix.trimStart();
      if (trimmed.toLowerCase().startsWith("ui ")) {
        const posPrefix = trimmed.slice(3).trim().toLowerCase();
        const items = VALID_STATUS_POSITIONS.filter((p) => p.startsWith(posPrefix)).map((p) => ({
          value: `ui ${p}`,
          label: p,
          description: UI_POSITION_LABELS[p]
        }));
        return items.length > 0 ? items : null;
      }
      const lower = trimmed.trim().toLowerCase();
      if (!lower) return SUBCOMMANDS;
      const matches = SUBCOMMANDS.filter((c) => c.value.startsWith(lower));
      return matches.length > 0 ? matches : null;
    },
    async handler(rawArgs, ctx) {
      const parts = rawArgs.trim().split(/\s+/).filter(Boolean);
      const rawSub = parts[0]?.toLowerCase();
      const arg = parts[1];
      if (!rawSub || rawSub === "on") {
        const wasEnabled = session.isEnabled();
        if (!wasEnabled) {
          await session.enable(ctx);
        }
        const header = wasEnabled ? "Browser Tabs \u5F53\u524D\u5DF2\u5F00\u542F\uFF08\u8F93\u5165 /browser off \u53EF\u5173\u95ED\uFF09" : "Browser Tabs \u5DF2\u5F00\u542F\uFF08\u8F93\u5165 /browser off \u53EF\u5173\u95ED\uFF09";
        await notifyDetailedStatus(ctx, header);
        return;
      }
      if (rawSub === "off") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs \u5F53\u524D\u5DF2\u5904\u4E8E\u5173\u95ED\u72B6\u6001\uFF08\u8F93\u5165 /browser \u53EF\u5F00\u542F\uFF09\u3002", "info");
          return;
        }
        session.disable();
        ctx.ui.notify("Browser Tabs \u5DF2\u5173\u95ED\uFF08\u8F93\u5165 /browser \u53EF\u91CD\u65B0\u5F00\u542F\uFF09\u3002", "info");
        return;
      }
      if (rawSub === "status") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs: \u672A\u5F00\u542F\uFF08\u9ED8\u8BA4\u5173\u95ED\uFF0C\u8F93\u5165 /browser \u6216 /browser on \u5F00\u542F\uFF09", "info");
          return;
        }
        await notifyDetailedStatus(ctx, "Browser Tabs: \u5DF2\u5F00\u542F\uFF08\u8F93\u5165 /browser off \u53EF\u5173\u95ED\uFF09");
        return;
      }
      if (rawSub === "ui") {
        let nextPos;
        if (arg && VALID_STATUS_POSITIONS.includes(arg)) {
          nextPos = arg;
        } else if (!arg && ctx.hasUI) {
          const current = statusUi.getPosition();
          const picked = await ctx.ui.select(
            `\u9009\u62E9 Browser \u72B6\u6001\u663E\u793A\u4F4D\u7F6E\uFF08\u5F53\u524D\uFF1A${current}\uFF09`,
            VALID_STATUS_POSITIONS.map((p) => UI_POSITION_LABELS[p])
          );
          if (!picked) return;
          const key = picked.split(" \u2014 ")[0]?.trim();
          if (key && VALID_STATUS_POSITIONS.includes(key)) {
            nextPos = key;
          }
        } else {
          ctx.ui.notify(
            `\u5F53\u524D\u4F4D\u7F6E\uFF1A${statusUi.getPosition()}
\u7528\u6CD5\uFF1A/browser ui <${VALID_STATUS_POSITIONS.join("|")}>`,
            "warning"
          );
          return;
        }
        if (nextPos) {
          statusUi.setPosition(nextPos);
          ctx.ui.notify(
            `Browser \u72B6\u6001\u680F\u4F4D\u7F6E\u5DF2\u5207\u6362\u4E3A\uFF1A${nextPos}${session.isEnabled() ? "" : "\uFF08\u5F53\u524D\u672A\u5F00\u542F\uFF0C\u8F93\u5165 /browser \u5F00\u542F\u540E\u751F\u6548\uFF09"}`,
            "info"
          );
        }
        return;
      }
      if (rawSub === "token") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const cfg = relayClient.getConfig();
        const copied = await copyToClipboard(cfg.token);
        ctx.ui.notify(
          [
            `Relay Address: http://${cfg.host}:${cfg.port}`,
            `Relay Token:   ${cfg.token}${copied ? "  (\u5DF2\u81EA\u52A8\u590D\u5236\u5230\u526A\u8D34\u677F)" : ""}`,
            `Config File:   ${relayClient.getConfigPath()}`,
            `\u63D0\u793A\uFF1A\u6253\u5F00 Chrome \u6269\u5C55 Popup\uFF0C\u70B9\u51FB\u300C\u7C98\u8D34\u5E76\u8FDE\u63A5\u300D\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\u3002`
          ].join("\n"),
          "info"
        );
        return;
      }
      if (rawSub === "rotate-token") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const { config: next, restarted } = await relayClient.rotateTokenAndRestart();
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        const copied = await copyToClipboard(next.token);
        ctx.ui.notify(
          [
            `\u5DF2\u8F6E\u6362\u65B0 Token\uFF1A${next.token}${copied ? "  (\u5DF2\u81EA\u52A8\u590D\u5236\u5230\u526A\u8D34\u677F)" : ""}`,
            `Relay \u91CD\u542F\u72B6\u6001\uFF1A${restarted ? "\u5DF2\u70ED\u91CD\u542F\u5E76\u751F\u6548" : "\u91CD\u542F\u5931\u8D25\uFF0C\u8BF7\u8FD0\u884C /browser restart"}`,
            `\u8BF7\u5728 Chrome \u6269\u5C55 Popup \u4E2D\u70B9\u51FB\u300C\u7C98\u8D34\u5E76\u8FDE\u63A5\u300D\u540C\u6B65\u65B0 Token\u3002`
          ].join("\n"),
          restarted ? "info" : "warning"
        );
        return;
      }
      if (rawSub === "restart") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const ok = await relayClient.restartRelay();
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        ctx.ui.notify(
          ok ? `\u672C\u5730 Relay \u5DF2\u91CD\u542F\u5E76\u8FDE\u63A5 (${relayClient.getBaseHttpUrl()})` : "\u65E0\u6CD5\u91CD\u542F\u6216\u8FDE\u63A5\u672C\u5730 Relay\uFF0C\u8BF7\u68C0\u67E5\u7AEF\u53E3\u5360\u7528",
          ok ? "info" : "error"
        );
        return;
      }
      if (rawSub === "tabs") {
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const reachable = await relayClient.ensureRelayRunning();
        if (!reachable) {
          ctx.ui.notify("\u672C\u5730 Relay \u672A\u8FD0\u884C\u3002", "error");
          return;
        }
        const { tabs, status } = await relayClient.refreshTabs();
        if (!status.extensionConnected) {
          ctx.ui.notify("Chrome \u6269\u5C55\u5C1A\u672A\u8FDE\u63A5\u3002\u8BF7\u8FD0\u884C /browser token \u5E76\u5728 Chrome \u6269\u5C55\u4E2D\u5B8C\u6210\u914D\u5BF9\u3002", "warning");
          return;
        }
        if (tabs.length === 0) {
          ctx.ui.notify("\u5F53\u524D\u672A\u68C0\u6D4B\u5230\u6253\u5F00\u7684 Chrome \u6807\u7B7E\u9875\u3002", "info");
          return;
        }
        const selectable = tabs.filter((t) => !t.restricted);
        if (ctx.hasUI && selectable.length > 0) {
          const options = selectable.map((t) => {
            const flags = [
              t.attached ? "\u25CF\u5DF2\u6302\u8F7D" : "",
              t.active ? "\u2605\u5F53\u524D" : "",
              status.authMode === "manual-allowlist" ? t.allowed ? "\u2713\u5141\u8BB8" : "\u2717\u672A\u6388\u6743" : ""
            ].filter(Boolean).join(" ");
            return `[#${t.tabId}] ${flags ? `(${flags}) ` : ""}${t.title || "(\u65E0\u6807\u9898)"} \u2014 ${t.url}`;
          });
          const picked = await ctx.ui.select("\u9009\u62E9\u4E00\u4E2A Chrome Tab \u63D2\u5165\u5230\u8F93\u5165\u6846", options);
          if (picked) {
            const idMatch = picked.match(/^\[#(\d+)\]/);
            const pickedTab = idMatch?.[1] ? selectable.find((t) => t.tabId === Number.parseInt(idMatch[1], 10)) : void 0;
            if (pickedTab) {
              ctx.ui.pasteToEditor(`${formatTabToken(pickedTab)} `);
            }
          }
          return;
        }
        const summary = tabs.map((t) => `- [#${t.tabId}] ${t.attached ? "\u25CF" : "\u25CB"} ${t.active ? "\u2605 " : ""}${t.title} (${t.url})`).join("\n");
        ctx.ui.notify(summary, "info");
        return;
      }
      if (rawSub === "attach") {
        const tabId = arg ? Number.parseInt(arg, 10) : NaN;
        if (!Number.isFinite(tabId) || tabId <= 0) {
          ctx.ui.notify("\u7528\u6CD5\uFF1A/browser attach <tabId>", "warning");
          return;
        }
        if (!session.isEnabled()) {
          await session.enable(ctx);
        }
        const res = await relayClient.attachTab(tabId);
        if (res.ok) {
          ctx.ui.notify(`\u5DF2\u6302\u8F7D Tab #${tabId}
CDP: ${res.cdpUrl}`, "info");
        } else {
          ctx.ui.notify(`\u6302\u8F7D\u5931\u8D25 [${res.errorCode}]: ${res.error}`, "error");
        }
        return;
      }
      if (rawSub === "detach") {
        if (!session.isEnabled()) {
          ctx.ui.notify("Browser Tabs \u5F53\u524D\u672A\u5F00\u542F\uFF0C\u8F93\u5165 /browser \u5F00\u542F\u540E\u53EF\u7BA1\u7406\u6807\u7B7E\u9875\u6302\u8F7D\u3002", "warning");
          return;
        }
        if (!arg || arg === "all") {
          const detached = await relayClient.detachAll();
          ctx.ui.notify(
            detached.length > 0 ? `\u5DF2\u65AD\u5F00 ${detached.length} \u4E2A\u6807\u7B7E\u9875\u7684\u8C03\u8BD5\u6302\u8F7D\uFF1A[${detached.join(", ")}]` : "\u5F53\u524D\u6CA1\u6709\u5DF2\u6302\u8F7D\u7684\u6807\u7B7E\u9875\u3002",
            "info"
          );
          return;
        }
        const tabId = Number.parseInt(arg, 10);
        if (!Number.isFinite(tabId) || tabId <= 0) {
          ctx.ui.notify("\u7528\u6CD5\uFF1A/browser detach [tabId|all]", "warning");
          return;
        }
        const ok = await relayClient.detachTab(tabId);
        ctx.ui.notify(ok ? `\u5DF2\u91CA\u653E Tab #${tabId} \u7684\u8C03\u8BD5\u6302\u8F7D` : `Tab #${tabId} \u672A\u5904\u4E8E\u6302\u8F7D\u72B6\u6001`, "info");
        return;
      }
      ctx.ui.notify(
        "\u672A\u77E5\u5B50\u547D\u4EE4\u3002\u53EF\u7528\uFF1Aon | off | status | tabs | token | ui | attach | detach | rotate-token | restart",
        "warning"
      );
    }
  });
}

// src/context-injector.ts
async function resolvePromptBrowserContext(prompt, relayClient, options) {
  const mentions = parseTabMentions(prompt);
  if (mentions.length === 0) {
    return { hasMentions: false, resolved: [], warnings: [] };
  }
  const warnings = [];
  const relayOk = await relayClient.ensureRelayRunning();
  if (!relayOk) {
    const errMsg = "Local Pi Browser Relay is not running and could not be started.";
    warnings.push(errMsg);
    return {
      hasMentions: true,
      resolved: mentions.map((mention) => ({ mention, attached: false, error: errMsg })),
      warnings,
      contextText: formatBrowserContextMessage(
        mentions.map((mention) => ({ mention, attached: false, error: errMsg })),
        options
      )
    };
  }
  let status = relayClient.getStatus();
  let tabs = relayClient.getTabs();
  try {
    const fresh = await relayClient.refreshTabs();
    tabs = fresh.tabs;
    status = fresh.status;
  } catch {
  }
  if (!status?.extensionConnected) {
    const errMsg = "Chrome extension is not connected to the local relay. Ask the user to load the extension and configure the token via `/browser token`.";
    warnings.push(errMsg);
    const resolved2 = mentions.map((mention) => ({ mention, attached: false, error: errMsg }));
    return {
      hasMentions: true,
      resolved: resolved2,
      warnings,
      contextText: formatBrowserContextMessage(resolved2, options)
    };
  }
  const config = relayClient.getConfig();
  const seenTabIds = /* @__PURE__ */ new Set();
  const resolved = [];
  for (const mention of mentions) {
    const tab = mention.kind === "active" ? relayClient.getActiveTab() : tabs.find((t) => t.tabId === mention.tabId);
    if (!tab) {
      const error = mention.kind === "active" ? "No attachable active Chrome tab found." : `Chrome tab #${mention.tabId} not found (it may have been closed).`;
      warnings.push(error);
      resolved.push({ mention, attached: false, error });
      continue;
    }
    if (seenTabIds.has(tab.tabId)) {
      continue;
    }
    seenTabIds.add(tab.tabId);
    const authorization = evaluateTabAuthorization(tab, { authMode: status.authMode });
    if (!authorization.ok) {
      warnings.push(authorization.message);
      resolved.push({ mention, tab, attached: false, error: authorization.message });
      continue;
    }
    const attachRes = await relayClient.attachTab(tab.tabId);
    if (!attachRes.ok) {
      const error = `[${attachRes.errorCode ?? "ATTACH_FAILED"}] ${attachRes.error ?? "Failed to attach tab"}`;
      warnings.push(`Tab #${tab.tabId}: ${error}`);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }
    const scopedToken = attachRes.cdpToken;
    if (!isCapabilityToken(scopedToken)) {
      const error = "[UNAUTHORIZED] Relay did not return a per-tab capability token; refusing to use the master relay token.";
      warnings.push(`Tab #${tab.tabId}: ${error}`);
      resolved.push({ mention, tab, attached: false, error });
      continue;
    }
    options?.onTabReferenced?.(tab.tabId);
    resolved.push({
      mention,
      tab: attachRes.tab ?? { ...tab, attached: true },
      attached: true,
      commandPrefix: buildAgentBrowserPrefix(
        config.host,
        config.port,
        scopedToken,
        tab.tabId,
        options?.sessionKey
      )
    });
  }
  return {
    hasMentions: true,
    resolved,
    warnings,
    contextText: formatBrowserContextMessage(resolved, options)
  };
}
function formatBrowserContextMessage(resolved, options) {
  const lines = [
    "<browser_tabs_context>",
    "The user referenced live Chrome browser tab(s) using `$tab:<id>` mentions.",
    "Use your built-in shell tool (`bash` or `powershell`) to control these tab(s) via the `agent-browser` CLI.",
    "Each tab command prefix below uses a per-tab Scoped CDP endpoint that isolates control strictly to that Chrome tab and safely ignores `Browser.close` so the user's real browser is never closed.",
    ""
  ];
  if (options?.agentBrowserInstalled === false) {
    lines.push(
      "WARNING: `agent-browser` CLI was not detected in PATH. Inform the user to install it (`npm i -g agent-browser`) or check PATH before running commands.",
      ""
    );
  }
  lines.push("Referenced Chrome tabs:");
  for (const item of resolved) {
    if (item.tab && item.attached && item.commandPrefix) {
      lines.push(
        `- ${item.mention.raw} -> Tab #${item.tab.tabId} [attached${item.tab.active ? ", active" : ""}]`,
        `  Title: ${item.tab.title || "(untitled)"}`,
        `  URL: ${item.tab.url}`,
        `  Command prefix: ${item.commandPrefix}`
      );
    } else if (item.tab) {
      lines.push(
        `- ${item.mention.raw} -> Tab #${item.tab.tabId} [UNAVAILABLE]`,
        `  Title: ${item.tab.title || "(untitled)"}`,
        `  URL: ${item.tab.url}`,
        `  Error: ${item.error ?? "Unable to attach"}`
      );
    } else {
      lines.push(`- ${item.mention.raw} -> [UNAVAILABLE] ${item.error ?? "Tab not found"}`);
    }
  }
  lines.push(
    "",
    "Recommended `agent-browser` workflow:",
    "1. Always include the exact tab command prefix (`--cdp <scoped-ws-url> --session <name>`) on every `agent-browser` call, using the `<name>` printed above. The URL uses a short-lived capability token scoped strictly to that single tab.",
    "2. Inspect interactive elements first: `<prefix> snapshot -i` (returns compact accessibility tree with `@e1`, `@e2`, ... refs).",
    '3. Interact using refs: `<prefix> click @e2`, `<prefix> fill @e3 "value"`, `<prefix> press Enter`, `<prefix> get text @e1`, `<prefix> eval "..."`.',
    "4. To visually inspect page layout or UI issues, capture a screenshot (`<prefix> screenshot <temp-path>.png`) and inspect the image with your `read` tool.",
    "5. Re-run `<prefix> snapshot -i` after any navigation or DOM state change before reusing refs.",
    "</browser_tabs_context>"
  );
  return lines.join("\n");
}

// ../relay-client/dist/client.js
import { spawn as spawn2 } from "node:child_process";
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// ../../node_modules/.pnpm/ws@8.23.0/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);
var wrapper_default = import_websocket.default;

// ../relay-server/dist/config.js
import crypto from "node:crypto";
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";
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
    throw new RelayConfigError(`Relay host must be a loopback address (${RELAY_LOOPBACK_HOSTS.join(", ")}); refusing to use "${input}"`);
  }
  return host;
}
function getDefaultRelayConfigDir() {
  const override = process.env.PI_BROWSER_RELAY_DIR?.trim();
  if (override) {
    return path2.resolve(override);
  }
  return path2.join(os.homedir(), ".pi", "browser-relay");
}
function getDefaultRelayConfigPath() {
  return path2.join(getDefaultRelayConfigDir(), "config.json");
}
function generateAuthToken() {
  return crypto.randomBytes(24).toString("base64url");
}
function readRelayConfig(configPath = getDefaultRelayConfigPath()) {
  try {
    const raw = fs2.readFileSync(configPath, "utf8");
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
  const dir = path2.dirname(configPath);
  fs2.mkdirSync(dir, { recursive: true, mode: 448 });
  const tempPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs2.writeFileSync(tempPath, `${JSON.stringify(config, null, 2)}
`, {
    encoding: "utf8",
    mode: 384
  });
  fs2.renameSync(tempPath, configPath);
  try {
    fs2.chmodSync(configPath, 384);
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
function rotateRelayToken(configPath = getDefaultRelayConfigPath()) {
  const existing = ensureRelayConfig({ configPath });
  const rotated = {
    ...existing,
    token: generateAuthToken(),
    updatedAt: Date.now()
  };
  writeRelayConfig(rotated, configPath);
  return rotated;
}

// ../relay-client/dist/client.js
function resolveRelayCliPath() {
  const here = path3.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path3.resolve(here, "relay-cli.mjs"),
    path3.resolve(here, "../dist/relay-cli.mjs"),
    path3.resolve(here, "../../relay-server/dist/cli.bundle.mjs"),
    path3.resolve(here, "../../relay-server/dist/cli.js")
  ];
  for (const candidate of candidates) {
    if (fs3.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}
var RelayClient = class {
  config = null;
  configPath;
  tabs = [];
  status = null;
  relayReachable = false;
  ws = null;
  reconnectTimer = null;
  closed = false;
  epoch = 0;
  listeners;
  relayCliPath;
  constructor(options) {
    this.configPath = options?.configPath ?? getDefaultRelayConfigPath();
    this.listeners = options?.listeners ?? {};
    this.relayCliPath = options?.relayCliPath ?? resolveRelayCliPath();
  }
  getConfig() {
    if (!this.config) {
      this.config = ensureRelayConfig({ configPath: this.configPath });
    }
    return this.config;
  }
  getConfigPath() {
    return this.configPath;
  }
  getTabs() {
    return this.tabs;
  }
  getStatus() {
    return this.status;
  }
  isRelayReachable() {
    return this.relayReachable;
  }
  getBaseHttpUrl() {
    const config = this.getConfig();
    return `http://${config.host}:${config.port}`;
  }
  getActiveTab() {
    const active = this.tabs.filter((t) => t.active && !t.restricted);
    if (active.length === 0)
      return void 0;
    active.sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0));
    return active[0];
  }
  async checkHealth(timeoutMs = 800) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.getBaseHttpUrl()}/health`, {
        signal: controller.signal
      });
      if (!res.ok)
        return { ok: false };
      const body = await res.json();
      return {
        ok: Boolean(body.ok),
        version: typeof body.version === "string" ? body.version : void 0,
        pid: typeof body.pid === "number" ? body.pid : void 0,
        port: typeof body.port === "number" ? body.port : void 0
      };
    } catch {
      return { ok: false };
    } finally {
      clearTimeout(timer);
    }
  }
  /**
   * Ask a running relay to shut down.
   *
   * `epoch` is the caller's ownership token: a start/restart flow that has already been
   * superseded must never kill the relay a newer flow just brought up, so the guard is
   * re-checked right before the shutdown request leaves this process.
   */
  async shutdownRunningRelay(tokenOverride, epoch) {
    const my = epoch ?? this.epoch;
    if (!this.isCurrent(my))
      return false;
    const health = await this.checkHealth(600);
    if (!this.isCurrent(my))
      return false;
    if (!health.ok)
      return true;
    const config = this.getConfig();
    const authToken = tokenOverride ?? config.token;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      try {
        await fetch(`${this.getBaseHttpUrl()}/api/shutdown`, {
          method: "POST",
          headers: { Authorization: `Bearer ${authToken}` },
          signal: controller.signal
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      const pid = health.pid ?? config.pid;
      if (typeof pid === "number" && pid > 0 && pid !== process.pid) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
        }
      }
    }
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 120));
      const next = await this.checkHealth(400);
      if (!next.ok) {
        this.relayReachable = false;
        return true;
      }
    }
    return false;
  }
  async ensureRelayRunning(options) {
    const my = this.epoch;
    this.config = ensureRelayConfig({ configPath: this.configPath });
    const cliPath = this.relayCliPath;
    const health = await this.checkHealth();
    if (!this.isCurrent(my))
      return false;
    if (health.ok) {
      if (options?.autoUpgrade !== false && cliPath && health.version && health.version !== PROTOCOL_VERSION) {
        await this.shutdownRunningRelay(void 0, my);
        if (!this.isCurrent(my))
          return false;
      } else {
        this.relayReachable = true;
        return true;
      }
    }
    if (!cliPath) {
      this.relayReachable = false;
      return false;
    }
    if (!this.isCurrent(my))
      return false;
    try {
      const child = spawn2(process.execPath, [cliPath, "--quiet", "--config", this.configPath], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
      });
      child.unref();
    } catch {
      this.relayReachable = false;
      return false;
    }
    const deadline = Date.now() + 4e3;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 150));
      if (!this.isCurrent(my))
        return false;
      const probe = await this.checkHealth(600);
      if (probe.ok) {
        this.relayReachable = true;
        return true;
      }
    }
    this.relayReachable = false;
    return false;
  }
  /** A start/restart flow owns the client only while its own epoch is still the newest one. */
  isCurrent(epoch) {
    return !this.closed && this.epoch === epoch;
  }
  async start() {
    const my = ++this.epoch;
    this.closed = false;
    const reachable = await this.ensureRelayRunning({ autoUpgrade: true });
    if (!this.isCurrent(my))
      return false;
    if (reachable) {
      await this.refreshTabs().catch(() => {
      });
      if (!this.isCurrent(my))
        return false;
    }
    this.connectEventStream();
    return reachable;
  }
  async restartRelay() {
    const my = ++this.epoch;
    this.closed = false;
    this.closeEventStreamOnly();
    await this.shutdownRunningRelay(void 0, my);
    if (!this.isCurrent(my))
      return false;
    const ok = await this.ensureRelayRunning({ autoUpgrade: false });
    if (!this.isCurrent(my))
      return false;
    if (ok) {
      await this.refreshTabs().catch(() => {
      });
      if (!this.isCurrent(my))
        return false;
      this.connectEventStream();
    }
    return ok;
  }
  async rotateTokenAndRestart() {
    const oldToken = this.getConfig().token;
    const my = ++this.epoch;
    this.closed = false;
    this.closeEventStreamOnly();
    await this.shutdownRunningRelay(oldToken, my);
    this.config = rotateRelayToken(this.configPath);
    if (!this.isCurrent(my)) {
      return { config: this.config, restarted: false };
    }
    const restarted = await this.ensureRelayRunning({ autoUpgrade: false });
    if (restarted && this.isCurrent(my)) {
      await this.refreshTabs().catch(() => {
      });
      if (this.isCurrent(my)) {
        this.connectEventStream();
      }
    }
    return { config: this.config, restarted };
  }
  closeEventStreamOnly() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.close(1e3, "Reconnecting");
      } catch {
      }
    }
  }
  connectEventStream() {
    if (this.closed)
      return;
    if (this.ws && (this.ws.readyState === wrapper_default.OPEN || this.ws.readyState === wrapper_default.CONNECTING)) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const config = this.getConfig();
    const wsUrl = `ws://${config.host}:${config.port}/api/events?token=${encodeURIComponent(config.token)}`;
    const ws = new wrapper_default(wsUrl);
    this.ws = ws;
    ws.on("open", () => {
      if (this.ws !== ws)
        return;
      this.relayReachable = true;
      this.listeners.onStatusChange?.(this.status, true);
    });
    ws.on("message", (raw) => {
      if (this.ws !== ws)
        return;
      let event;
      try {
        event = JSON.parse(raw.toString("utf8"));
      } catch {
        return;
      }
      if (event.type === "status") {
        this.status = event.status;
        this.relayReachable = true;
        this.listeners.onStatusChange?.(this.status, true);
      } else if (event.type === "tabs") {
        this.tabs = event.tabs;
        this.listeners.onTabsChange?.(this.tabs);
      } else if (event.type === "tab.removed") {
        this.listeners.onTabRemoved?.(event.tabId);
      } else if (event.type === "debugger.detached") {
        this.listeners.onDebuggerDetached?.(event.tabId, event.reason);
      }
    });
    ws.on("close", () => {
      if (this.ws === ws) {
        this.ws = null;
        this.relayReachable = false;
        this.listeners.onStatusChange?.(this.status, false);
        this.scheduleReconnect();
      }
    });
    ws.on("error", () => {
    });
  }
  scheduleReconnect() {
    if (this.closed || this.reconnectTimer)
      return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed) {
        void this.ensureRelayRunning({ autoUpgrade: false }).then((ok) => {
          if (ok && !this.closed) {
            this.connectEventStream();
          } else if (!this.closed) {
            this.scheduleReconnect();
          }
        });
      }
    }, 3e3);
    this.reconnectTimer.unref();
  }
  async apiRequest(method, apiPath, body) {
    const config = this.getConfig();
    const res = await fetch(`${this.getBaseHttpUrl()}${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.token}`,
        ...body !== void 0 ? { "content-type": "application/json" } : {}
      },
      body: body !== void 0 ? JSON.stringify(body) : void 0
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error ?? `HTTP ${res.status}`;
      const code = data.errorCode ?? "HTTP_ERROR";
      throw Object.assign(new Error(msg), { errorCode: code, status: res.status });
    }
    return data;
  }
  async refreshTabs() {
    const data = await this.apiRequest("GET", "/api/tabs");
    this.tabs = data.tabs;
    this.status = data.status;
    this.relayReachable = true;
    this.listeners.onTabsChange?.(this.tabs);
    this.listeners.onStatusChange?.(this.status, true);
    return data;
  }
  async attachTab(tabId) {
    try {
      const res = await this.apiRequest("POST", `/api/tabs/${tabId}/attach`);
      if (!isCapabilityToken(res.cdpToken)) {
        return {
          ok: false,
          errorCode: "UNAUTHORIZED",
          error: "Relay did not return a per-tab capability token; refusing to fall back to the master relay token."
        };
      }
      return {
        ok: true,
        tab: res.tab,
        cdpToken: res.cdpToken,
        cdpTokenExpiresAt: typeof res.cdpTokenExpiresAt === "number" ? res.cdpTokenExpiresAt : 0,
        cdpUrl: typeof res.cdpUrl === "string" ? res.cdpUrl : ""
      };
    } catch (err) {
      const errorCode = err?.errorCode ?? "INTERNAL_ERROR";
      const error = err instanceof Error ? err.message : String(err);
      return { ok: false, errorCode, error };
    }
  }
  async detachTab(tabId) {
    const res = await this.apiRequest("POST", `/api/tabs/${tabId}/detach`);
    return Boolean(res.detached);
  }
  async detachAll() {
    const res = await this.apiRequest("POST", "/api/tabs/detach-all");
    return res.detached ?? [];
  }
  dispose() {
    this.closed = true;
    this.epoch += 1;
    this.closeEventStreamOnly();
    this.tabs = [];
    this.status = null;
    this.relayReachable = false;
  }
};

// src/index.ts
var AGENT_BROWSER_NEG_CACHE_MS = 3e4;
function spawnAgentBrowserSessionClose(sessionName) {
  try {
    const child = spawn3("agent-browser", ["--session", sessionName, "close"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.once("error", () => {
    });
    child.unref();
  } catch {
  }
}
function piBrowserTabsExtension(pi, deps) {
  const sessionKey = crypto2.randomBytes(4).toString("hex");
  const closeAgentBrowserSession = deps?.closeAgentBrowserSession ?? spawnAgentBrowserSessionClose;
  const cleanupAgentBrowserSession = (tabId) => {
    closeAgentBrowserSession(buildSessionName(tabId, sessionKey));
  };
  let activeCtx = null;
  let enabled = false;
  let sessionBound = false;
  let generation = 0;
  let enableInFlight = null;
  let agentBrowserCheckCache = null;
  const tabMruMap = /* @__PURE__ */ new Map();
  const usedSessionTabIds = /* @__PURE__ */ new Set();
  const markTabUsed = (tabId) => {
    tabMruMap.set(tabId, Date.now());
    usedSessionTabIds.add(tabId);
  };
  const cleanupUsedAgentBrowserSessions = () => {
    for (const tabId of usedSessionTabIds) {
      cleanupAgentBrowserSession(tabId);
    }
    usedSessionTabIds.clear();
  };
  const checkAgentBrowser = async () => {
    if (agentBrowserCheckCache && (agentBrowserCheckCache.installed || Date.now() - agentBrowserCheckCache.checkedAt < AGENT_BROWSER_NEG_CACHE_MS)) {
      return agentBrowserCheckCache;
    }
    try {
      const res = await pi.exec("agent-browser", ["--version"], { timeout: 4e3 });
      if (res.code === 0) {
        agentBrowserCheckCache = {
          installed: true,
          version: res.stdout.trim() || res.stderr.trim() || "installed",
          checkedAt: Date.now()
        };
        return agentBrowserCheckCache;
      }
    } catch {
    }
    agentBrowserCheckCache = { installed: false, checkedAt: Date.now() };
    return agentBrowserCheckCache;
  };
  let statusUi;
  const relayClient = deps?.relayClient ?? new RelayClient({
    listeners: {
      onStatusChange: (status, reachable) => {
        if (enabled) {
          statusUi.update(status, reachable);
        }
      },
      onTabRemoved: (tabId) => {
        tabMruMap.delete(tabId);
        if (usedSessionTabIds.delete(tabId)) {
          cleanupAgentBrowserSession(tabId);
        }
      },
      onDebuggerDetached: (tabId, reason) => {
        if (enabled && activeCtx?.hasUI && reason !== "canceled_by_user") {
          activeCtx.ui.notify(`Chrome Tab #${tabId} \u8C03\u8BD5\u8FDE\u63A5\u5DF2\u65AD\u5F00 (${reason})`, "info");
        }
      }
    }
  });
  const uiConfigPath = path4.join(path4.dirname(relayClient.getConfigPath()), "ui.json");
  statusUi = createBrowserStatusController(pi, uiConfigPath, { enabled: false });
  const session = {
    isEnabled: () => enabled,
    enable: async (ctx) => {
      activeCtx = ctx;
      if (!sessionBound) {
        statusUi.bindSession(ctx);
        sessionBound = true;
      }
      if (enabled && !enableInFlight) {
        statusUi.setEnabled(true);
        statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
        return relayClient.isRelayReachable();
      }
      const pending = enableInFlight;
      if (pending) {
        return pending.promise;
      }
      enabled = true;
      const my = ++generation;
      statusUi.setEnabled(true);
      statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
      const promise = (async () => {
        try {
          const reachable = await relayClient.start();
          if (!enabled || my !== generation) {
            return false;
          }
          statusUi.update(relayClient.getStatus(), relayClient.isRelayReachable());
          return reachable;
        } finally {
          if (enableInFlight?.generation === my) {
            enableInFlight = null;
          }
        }
      })();
      enableInFlight = { generation: my, promise };
      return promise;
    },
    disable: () => {
      generation += 1;
      enabled = false;
      enableInFlight = null;
      cleanupUsedAgentBrowserSessions();
      relayClient.dispose();
      statusUi.setEnabled(false);
      statusUi.update(null, false);
    }
  };
  registerBrowserCommand({
    pi,
    relayClient,
    checkAgentBrowser,
    statusUi,
    session
  });
  pi.on("session_start", async (_event, ctx) => {
    activeCtx = ctx;
    statusUi.bindSession(ctx);
    sessionBound = true;
    if (ctx.hasUI) {
      ctx.ui.addAutocompleteProvider(
        (current) => createBrowserTabAutocompleteProvider(current, {
          isEnabled: () => enabled,
          getTabs: () => relayClient.getTabs(),
          getActiveTab: () => relayClient.getActiveTab(),
          getAuthMode: () => relayClient.getStatus()?.authMode ?? "on-demand",
          getLastUsedAt: (tabId) => tabMruMap.get(tabId) ?? 0,
          fuzzyFilter
        })
      );
    }
  });
  pi.on("before_agent_start", async (event, ctx) => {
    activeCtx = ctx;
    if (!enabled || event.messageType !== "user") {
      return;
    }
    const ab = await checkAgentBrowser();
    const result = await resolvePromptBrowserContext(event.prompt, relayClient, {
      agentBrowserInstalled: ab.installed,
      onTabReferenced: markTabUsed,
      sessionKey
    });
    if (!result.hasMentions || !result.contextText) {
      return;
    }
    if (ctx.hasUI && result.warnings.length > 0) {
      ctx.ui.notify(`Browser Tab \u63D0\u793A\uFF1A
${result.warnings.join("\n")}`, "warning");
    }
    return {
      message: {
        customType: "pi-browser-tabs-context",
        content: result.contextText,
        display: false,
        details: {
          resolvedTabs: result.resolved.map((r) => ({
            raw: r.mention.raw,
            tabId: r.tab?.tabId,
            url: r.tab?.url,
            attached: r.attached,
            error: r.error
          }))
        }
      }
    };
  });
  pi.on("tool_call", async (event) => {
    if (!enabled) {
      return;
    }
    if (event.toolName !== "bash" && event.toolName !== "powershell") {
      return;
    }
    const command = typeof event.input.command === "string" ? event.input.command : "";
    if (!command || !command.includes("agent-browser")) {
      return;
    }
    const tabIds = extractTabIdsFromCommand(command);
    if (tabIds.length === 0) return;
    const my = generation;
    const status = relayClient.getStatus();
    if (status?.extensionConnected && status.authMode === "on-demand") {
      for (const tabId of tabIds) {
        await relayClient.attachTab(tabId).catch(() => {
        });
        if (!enabled || my !== generation) return;
        markTabUsed(tabId);
      }
    }
  });
  pi.on("session_shutdown", async () => {
    generation += 1;
    enabled = false;
    enableInFlight = null;
    sessionBound = false;
    cleanupUsedAgentBrowserSessions();
    statusUi.dispose();
    relayClient.dispose();
    activeCtx = null;
  });
}
export {
  piBrowserTabsExtension as default
};
//# sourceMappingURL=index.js.map
