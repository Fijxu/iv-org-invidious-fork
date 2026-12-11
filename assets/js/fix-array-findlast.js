/*!
 * Array.prototype.findLast / findLastIndex polyfill — ES5 syntax.
 * Firefox 104+, Chrome 97+, Safari 15.4+. Load before the code that uses it.
 */
(function (root, factory) {
  "use strict";
  var impl = factory(root);
  if (
    typeof module === "object" &&
    module &&
    typeof module.exports === "object"
  ) {
    module.exports = impl;
  } else if (typeof define === "function" && define.amd) {
    define([], function () {
      return impl;
    });
  } else {
    impl.install(root);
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

    /* Non-enumerable, or `for...in` over arrays starts yielding "findLast". */
    function defineMethod(obj, name, fn) {
      if (typeof Object.defineProperty === "function") {
        try {
          Object.defineProperty(obj, name, {
            value: fn,
            writable: true,
            enumerable: false,
            configurable: true,
          });
          return;
        } catch (e) {
          /* fall through */
        }
      }
      obj[name] = fn;
    }

    /* Generic over array-likes: real arrays, arguments, NodeList, strings. */
    function toLength(value) {
      var len = Number(value);
      if (len !== len || len <= 0) return 0; // NaN, negative
      if (len > 9007199254740991) return 9007199254740991; // 2^53 - 1
      return Math.floor(len);
    }

    function findLast(predicate, thisArg) {
      if (this === null || this === undefined) {
        throw new TypeError(
          "Array.prototype.findLast called on null or undefined",
        );
      }
      if (typeof predicate !== "function") {
        throw new TypeError(predicate + " is not a function");
      }
      var O = Object(this);
      var len = toLength(O.length);
      for (var i = len - 1; i >= 0; i--) {
        /* Spec uses Get, not HasProperty: holes are visited as undefined. */
        var value = O[i];
        if (predicate.call(thisArg, value, i, O)) return value;
      }
      return undefined;
    }

    function findLastIndex(predicate, thisArg) {
      if (this === null || this === undefined) {
        throw new TypeError(
          "Array.prototype.findLastIndex called on null or undefined",
        );
      }
      if (typeof predicate !== "function") {
        throw new TypeError(predicate + " is not a function");
      }
      var O = Object(this);
      var len = toLength(O.length);
      for (var i = len - 1; i >= 0; i--) {
        if (predicate.call(thisArg, O[i], i, O)) return i;
      }
      return -1;
    }

    function install(target) {
      if (!target || !target.Array) return;

      if (typeof target.Array.prototype.findLast !== "function") {
        defineMethod(target.Array.prototype, "findLast", findLast);
      }
      if (typeof target.Array.prototype.findLastIndex !== "function") {
        defineMethod(target.Array.prototype, "findLastIndex", findLastIndex);
      }

      /* Typed arrays do NOT inherit from Array.prototype — patch separately. */
      var names = [
        "Int8Array",
        "Uint8Array",
        "Uint8ClampedArray",
        "Int16Array",
        "Uint16Array",
        "Int32Array",
        "Uint32Array",
        "Float32Array",
        "Float64Array",
        "BigInt64Array",
        "BigUint64Array",
      ];
      for (var i = 0; i < names.length; i++) {
        var Ctor = target[names[i]];
        if (typeof Ctor !== "function" || !Ctor.prototype) continue;
        if (typeof Ctor.prototype.findLast !== "function") {
          defineMethod(Ctor.prototype, "findLast", findLast);
        }
        if (typeof Ctor.prototype.findLastIndex !== "function") {
          defineMethod(Ctor.prototype, "findLastIndex", findLastIndex);
        }
      }
    }

    return {
      install: install,
      findLast: findLast,
      findLastIndex: findLastIndex,
    };
  },
);
