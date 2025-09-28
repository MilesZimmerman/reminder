// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, euint256, ebool, externalEuint32, externalEuint256} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title On-chain Reminder with FHE-protected content
/// @notice Single-contract implementation complying with the requirements document.
/// @dev Follows Zama FHEVM usage patterns for external encrypted inputs and handle-based decryption.
contract Reminder is SepoliaConfig {
    struct Task {
        address owner;
        uint256 id;
        uint64 triggerAt; // UTC timestamp (seconds)
        euint256 content; // encrypted content handle (arbitrary text encoded as uint256 chunks)
        bool cancelled;
        bool triggered;
    }

    /// @dev monotonically increasing task id
    uint256 private _nextId = 1;

    /// @dev mapping task id => Task
    mapping(uint256 => Task) private _tasks;

    /// @dev user address => list of owned task ids
    mapping(address => uint256[]) private _userTasks;

    event TaskCreated(uint256 indexed id, address indexed owner, uint64 triggerAt, euint256 content);
    event TaskCancelled(uint256 indexed id, address indexed owner);
    event ReminderTriggered(uint256 indexed id, address indexed owner, uint64 triggerAt, euint256 content);

    /// @notice Create a reminder task with encrypted content and a public trigger time.
    /// @param triggerAt UTC timestamp in seconds
    /// @param encContent external encrypted uint256 representing content hash/encoded chunk
    /// @param inputProof input proof for the external encrypted value
    function createTask(
        uint64 triggerAt,
        externalEuint256 encContent,
        bytes calldata inputProof
    ) external returns (uint256 id) {
        // Convert external input to internal encrypted value (verifies proof)
        euint256 content = FHE.fromExternal(encContent, inputProof);

        id = _nextId++;
        _tasks[id] = Task({
            owner: msg.sender,
            id: id,
            triggerAt: triggerAt,
            content: content,
            cancelled: false,
            triggered: false
        });
        _userTasks[msg.sender].push(id);

        // Allow contract and user to decrypt this handle later
        FHE.allowThis(content);
        FHE.allow(content, msg.sender);

        emit TaskCreated(id, msg.sender, triggerAt, content);
    }

    /// @notice Cancel a task before it is triggered.
    function cancelTask(uint256 id) external {
        Task storage t = _tasks[id];
        require(t.owner == msg.sender, "NOT_OWNER");
        require(!t.cancelled, "ALREADY_CANCELLED");
        require(!t.triggered, "ALREADY_TRIGGERED");
        t.cancelled = true;
        emit TaskCancelled(id, msg.sender);
    }

    /// @notice Return a user's task ids.
    function getMyTaskIds() external view returns (uint256[] memory) {
        return _userTasks[msg.sender];
    }

    /// @notice Return a task public metadata and encrypted content handle.
    function getTask(uint256 id)
        external
        view
        returns (
            address owner,
            uint64 triggerAt,
            bool cancelled,
            bool triggered,
            euint256 content
        )
    {
        Task storage t = _tasks[id];
        return (t.owner, t.triggerAt, t.cancelled, t.triggered, t.content);
    }

    /// @notice Trigger tasks that have reached their time. Can be called by keeper/relayer/anyone.
    /// @dev Emits ReminderTriggered for each eligible task. Re-allow handles afterwards.
    function triggerDue(uint256[] calldata ids) external {
        uint64 nowTs = uint64(block.timestamp);
        for (uint256 i = 0; i < ids.length; i++) {
            uint256 id = ids[i];
            Task storage t = _tasks[id];
            if (t.owner == address(0)) continue;
            if (t.cancelled || t.triggered) continue;
            if (t.triggerAt > nowTs) continue;

            t.triggered = true;
            // Ensure readability for contract and user after state change
            FHE.allowThis(t.content);
            FHE.allow(t.content, t.owner);
            emit ReminderTriggered(id, t.owner, t.triggerAt, t.content);
        }
    }
}


