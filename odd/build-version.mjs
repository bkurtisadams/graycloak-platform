// Optional fourth component for intermediate releases, e.g. v1.1038.14.1.
export function compareBuild(a,b) {
  function parts(value) {
    if (!/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(value)) throw Error("Invalid build "+value);
    return value.slice(1).split(".").map(Number);
  }
  const x=parts(a), y=parts(b);
  for(let i=0;i<4;i++) {
    const delta=(x[i]??0)-(y[i]??0);
    if(delta) return Math.sign(delta);
  }
  return 0;
}
