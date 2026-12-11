/*!
 * structuredClone polyfill — ES5 syntax, ES5-safe fallbacks.
 * Targets: Firefox < 94, Safari < 15.4, Chrome < 98, IE11.
 */
(function (root, factory) {
  "use strict";
  var impl = factory(root);
  if (
    typeof module === "object" &&
    module &&
    typeof module.exports === "object"
  ) {
    module.exports = impl; // CommonJS
  } else if (typeof define === "function" && define.amd) {
    define([], function () {
      return impl;
    }); // AMD
  } else if (root && typeof root.structuredClone !== "function") {
    root.structuredClone = impl; // browser global, never overwrite native
  }
})(
  typeof globalThis !== "undefined"
    ? globalThis
    : typeof self !== "undefined"
      ? self
      : typeof window !== "undefined"
        ? window
        : this,
  function (root) {
    "use strict";

    var objToString = Object.prototype.toString;
    var hasOwn = Object.prototype.hasOwnProperty;

    /* ------------------------------------------------------------------ */
    /* small helpers                                                       */
    /* ------------------------------------------------------------------ */

    function tagOf(v) {
      return objToString.call(v).slice(8, -1);
    }

    function indexOf(arr, item) {
      if (typeof arr.indexOf === "function") return arr.indexOf(item);
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === item) return i;
      }
      return -1;
    }

    /* Identity map: WeakMap -> Map -> linear arrays (IE11). */
    function createIdMap() {
      var wm, m, ks, vs;
      if (typeof WeakMap === "function") {
        wm = new WeakMap();
        return {
          has: function (k) {
            return wm.has(k);
          },
          get: function (k) {
            return wm.get(k);
          },
          set: function (k, v) {
            wm.set(k, v);
            return v;
          },
        };
      }
      if (typeof Map === "function") {
        m = new Map();
        return {
          has: function (k) {
            return m.has(k);
          },
          get: function (k) {
            return m.get(k);
          },
          set: function (k, v) {
            m.set(k, v);
            return v;
          },
        };
      }
      ks = [];
      vs = [];
      return {
        has: function (k) {
          return indexOf(ks, k) !== -1;
        },
        get: function (k) {
          var i = indexOf(ks, k);
          return i === -1 ? undefined : vs[i];
        },
        set: function (k, v) {
          var i = indexOf(ks, k);
          if (i === -1) {
            ks.push(k);
            vs.push(v);
          } else {
            vs[i] = v;
          }
          return v;
        },
      };
    }

    function dataCloneError(msg) {
      var err;
      if (typeof DOMException === "function") {
        try {
          err = new DOMException(msg, "DataCloneError");
        } catch (e) {
          err = null;
        }
        if (err && err.name === "DataCloneError") return err;
      }
      err = new Error(msg);
      try {
        err.name = "DataCloneError";
      } catch (e2) {}
      return err;
    }

    function regexpFlags(re) {
      var f = "";
      if (typeof re.flags === "string") return re.flags;
      if (re.global) f += "g";
      if (re.ignoreCase) f += "i";
      if (re.multiline) f += "m";
      if (re.sticky) f += "y";
      if (re.unicode) f += "u";
      if (re.dotAll) f += "s";
      return f;
    }

    function copyArrayBuffer(buf) {
      var out, i, src;
      if (typeof buf.slice === "function") return buf.slice(0);
      out = new ArrayBuffer(buf.byteLength);
      src = new Uint8Array(buf);
      new Uint8Array(out).set(src);
      return out;
    }

    var VIEW_TAGS = {
      DataView: 1,
      Int8Array: 1,
      Uint8Array: 1,
      Uint8ClampedArray: 1,
      Int16Array: 1,
      Uint16Array: 1,
      Int32Array: 1,
      Uint32Array: 1,
      Float32Array: 1,
      Float64Array: 1,
      BigInt64Array: 1,
      BigUint64Array: 1,
    };

    var HANDLE_TAGS = {
      ImageBitmap: 1,
      OffscreenCanvas: 1,
      MessagePort: 1,
    };

    var UNCLONEABLE_TAGS = {
      WeakMap: "WeakMap",
      WeakSet: "WeakSet",
      Promise: "Promise",
      WeakRef: "WeakRef",
      FinalizationRegistry: "FinalizationRegistry",
    };

    function isArrayIndexKey(key, len) {
      var n = Number(key);
      if (String(n >>> 0) !== key || n === 4294967295) return false;
      return n < len;
    }

    /* ------------------------------------------------------------------ */
    /* the clone implementation                                            */
    /* ------------------------------------------------------------------ */

    function structuredClonePolyfill(value, options) {
      var transfer, moved, seen, i, t;

      transfer = (options && options.transfer) || [];
      moved = createIdMap();
      seen = createIdMap();

      for (i = 0; i < transfer.length; i++) {
        t = transfer[i];
        if (t === null || (typeof t !== "object" && typeof t !== "function")) {
          throw dataCloneError("Value in transfer list is not transferable");
        }
        if (tagOf(t) === "ArrayBuffer") {
          /* Pure JS cannot detach the source buffer, so the clone gets a copy
             and the original stays usable. Documented deviation. */
          moved.set(t, copyArrayBuffer(t));
        } else if (HANDLE_TAGS[tagOf(t)] === 1) {
          /* ImageBitmap / MessagePort / OffscreenCanvas: reference pass-through. */
          moved.set(t, t);
        } else {
          throw dataCloneError("Value in transfer list is not transferable");
        }
      }

      return serialize(value);

      /* ---------------- inner recursion ---------------- */

      function copyView(view) {
        var buffer = serialize(view.buffer);
        var ctor = view.constructor;
        var out;
        if (tagOf(view) === "DataView") {
          if (typeof DataView !== "function")
            throw dataCloneError("DataView could not be cloned");
          return new DataView(buffer, view.byteOffset, view.byteLength);
        }
        try {
          out = new ctor(buffer, view.byteOffset, view.length);
        } catch (e) {
          out = new root[tagOf(view)](buffer, view.byteOffset, view.length);
        }
        return out;
      }

      function cloneError(input) {
        var name = input.name;
        var message = input.message;
        var out, keys, i, k;
        try {
          out = new input.constructor(message);
          if (tagOf(out) !== "Error") throw new Error("fallback");
        } catch (e) {
          out = new Error(message);
        }
        try {
          out.name = name;
        } catch (e2) {}
        try {
          out.message = message;
        } catch (e3) {}
        if (hasOwn.call(input, "stack")) {
          try {
            out.stack = input.stack;
          } catch (e4) {}
        }
        if (hasOwn.call(input, "cause")) {
          try {
            out.cause = serialize(input.cause);
          } catch (e5) {}
        }
        keys = Object.keys(input);
        for (i = 0; i < keys.length; i++) {
          k = keys[i];
          if (k === "name" || k === "message" || k === "stack" || k === "cause")
            continue;
          out[k] = serialize(input[k]);
        }
        return out;
      }

      function cloneFile(input) {
        var out;
        if (typeof File === "function") {
          try {
            return new File([input], input.name, {
              type: input.type,
              lastModified: input.lastModified,
            });
          } catch (e) {
            /* fall through */
          }
        }
        out = input.slice(0, input.size, input.type); /* Blob, loses name */
        return out;
      }

      function serialize(input) {
        var type, tag, out, keys, len, i, k;

        if (input === null) return null;

        type = typeof input;
        if (
          type === "undefined" ||
          type === "boolean" ||
          type === "number" ||
          type === "string" ||
          type === "bigint"
        ) {
          return input;
        }
        if (type === "symbol")
          throw dataCloneError("Symbol value could not be cloned");
        if (type === "function")
          throw dataCloneError("Function object could not be cloned");

        if (moved.has(input)) return moved.get(input);
        if (seen.has(input)) return seen.get(input);

        /* host objects that must throw */
        if (
          typeof input.nodeType === "number" &&
          typeof input.nodeName === "string"
        ) {
          throw dataCloneError("Node could not be cloned");
        }
        if (input === root && root && typeof root.document === "object") {
          throw dataCloneError("Window could not be cloned");
        }

        tag = tagOf(input);

        if (UNCLONEABLE_TAGS[tag] === 1 && UNCLONEABLE_TAGS[tag]) {
          throw dataCloneError(tag + " could not be cloned");
        }
        if (UNCLONEABLE_TAGS.hasOwnProperty(tag)) {
          throw dataCloneError(UNCLONEABLE_TAGS[tag] + " could not be cloned");
        }

        switch (tag) {
          case "ArrayBuffer":
            out = copyArrayBuffer(input);
            seen.set(input, out);
            return out;

          case "SharedArrayBuffer":
            seen.set(input, input);
            return input; /* spec shares the same data block */

          case "Date":
            out = new Date(input.getTime());
            seen.set(input, out);
            return out;

          case "RegExp":
            try {
              out = new RegExp(input.source, regexpFlags(input));
            } catch (e) {
              out = new RegExp(input.source);
            }
            try {
              out.lastIndex = input.lastIndex;
            } catch (e2) {}
            seen.set(input, out);
            return out;

          case "Boolean":
          case "Number":
          case "String":
          case "BigInt":
            return Object(input.valueOf());

          case "Map":
            if (typeof Map !== "function")
              throw dataCloneError("Map could not be cloned");
            out = new Map();
            seen.set(input, out);
            Map.prototype.forEach.call(input, function (v, key) {
              out.set(serialize(key), serialize(v));
            });
            return out;

          case "Set":
            if (typeof Set !== "function")
              throw dataCloneError("Set could not be cloned");
            out = new Set();
            seen.set(input, out);
            Set.prototype.forEach.call(input, function (v) {
              out.add(serialize(v));
            });
            return out;

          case "Error":
            out = cloneError(input);
            seen.set(input, out);
            return out;

          case "DOMException":
            if (typeof DOMException === "function") {
              try {
                out = new DOMException(input.message, input.name);
                seen.set(input, out);
                return out;
              } catch (e) {
                /* fall through */
              }
            }
            out = cloneError(input);
            seen.set(input, out);
            return out;

          case "Blob":
            out =
              typeof input.slice === "function"
                ? input.slice(0, input.size, input.type)
                : input;
            seen.set(input, out);
            return out;

          case "File":
            out = cloneFile(input);
            seen.set(input, out);
            return out;

          case "ImageData":
            if (typeof ImageData !== "function")
              throw dataCloneError("ImageData could not be cloned");
            out = new ImageData(
              new Uint8ClampedArray(input.data),
              input.width,
              input.height,
            );
            seen.set(input, out);
            return out;

          case "FileList":
            if (typeof DataTransfer === "function") {
              var dt = new DataTransfer();
              for (i = 0; i < input.length; i++)
                dt.items.add(serialize(input[i]));
              return dt.files;
            }
            out = [];
            for (i = 0; i < input.length; i++) out.push(serialize(input[i]));
            return out;

          case "Array":
            len = input.length;
            out = new Array(len);
            seen.set(input, out);
            for (i = 0; i < len; i++)
              out[i] = serialize(input[i]); /* holes -> undefined */
            keys = Object.keys(input);
            for (i = 0; i < keys.length; i++) {
              k = keys[i];
              if (isArrayIndexKey(k, len)) continue;
              out[k] = serialize(input[k]);
            }
            return out;
        }

        if (VIEW_TAGS.hasOwnProperty(tag)) {
          out = copyView(input);
          seen.set(input, out);
          return out;
        }
        if (HANDLE_TAGS.hasOwnProperty(tag)) {
          return input; /* cannot be cloned synchronously in pure JS */
        }

        /* everything else -> plain object, prototype dropped */
        out = {};
        seen.set(input, out);
        keys = Object.keys(input);
        for (i = 0; i < keys.length; i++) {
          k = keys[i];
          out[k] = serialize(input[k]);
        }
        return out;
      }
    }

    return structuredClonePolyfill;
  },
);
