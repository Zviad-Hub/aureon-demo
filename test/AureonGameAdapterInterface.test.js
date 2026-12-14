const { expect } = require("chai");
const { artifacts } = require("hardhat");

describe("AUREON game adapter interface", function () {
  let abi;

  before(async function () {
    const artifact = await artifacts.readArtifact("IAureonGameAdapter");
    abi = artifact.abi;
  });

  it("exposes stable game and immutable rules identity", function () {
    for (const name of ["gameId", "gameVersion", "rulesHash", "configurationHash"]) {
      const fn = abi.find(item => item.type === "function" && item.name === name);
      expect(fn, name + " must exist").to.not.equal(undefined);
      expect(fn.stateMutability).to.equal("view");
    }
  });

  it("exposes configuration validation and conservative maximum-outflow calculation", function () {
    const validate = abi.find(item => item.type === "function" && item.name === "validateRoundConfig");
    const maximum = abi.find(item => item.type === "function" && item.name === "maximumPlayerOutflow");
    expect(validate.stateMutability).to.equal("view");
    expect(validate.inputs.map(x => x.type)).to.deep.equal(["bytes"]);
    expect(maximum.stateMutability).to.equal("view");
    expect(maximum.inputs.map(x => x.type)).to.deep.equal(["uint256", "bytes"]);
    expect(maximum.outputs.map(x => x.type)).to.deep.equal(["uint256"]);
  });

  it("exposes deterministic result evaluation without recipient or transfer parameters", function () {
    const derive = abi.find(item => item.type === "function" && item.name === "deriveOutcome");
    expect(derive.stateMutability).to.equal("view");
    expect(derive.inputs.map(x => x.type)).to.deep.equal(["bytes32", "bytes32", "bytes"]);
    expect(derive.outputs.map(x => x.type)).to.deep.equal(["bytes32", "uint256"]);
    expect(abi.some(item => item.type === "function" && /transfer|claim|withdraw|recipient/i.test(item.name))).to.equal(false);
  });
});
