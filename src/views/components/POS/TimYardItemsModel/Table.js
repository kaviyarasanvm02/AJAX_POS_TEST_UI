import React, { useEffect, useState } from "react";
import { Input, Table } from "reactstrap";
import { getTimYardItems } from "helper/items-helper";

const TimYardTransTable = ({ className, itemCode, warehouseCode, closeModal, setTimYardTrans }) => {
  const [timyardTran, setTimYardTran] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const trxs = await getTimYardItems(itemCode, warehouseCode);

        // 1. Set Local State
        setTimYardTran(trxs);

        // 2. IMPORTANT: Sync with Parent State immediately
        if (setTimYardTrans) {
          setTimYardTrans(trxs);
        }
      } catch (error) {
        console.error("Error fetching TimYard items:", error);
      }
    };
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemCode, warehouseCode]);

  const handleNoPcsChange = (index, item, inputValue) => {
    const value = parseFloat(inputValue) || 0; // Ensure it's a number
    const updatedTrans = [...timyardTran];
    const currentRow = { ...updatedTrans[index] }; // Create copy of the row

    // Validation
    if (value < 0) {
      alert('Value cannot be negative!');
      return;
    }

    const availablePieces = parseFloat(currentRow.AvailablePieces) || 0;
    if (value > availablePieces) {
      alert(`Value cannot exceed available pieces (${availablePieces})!`);
      return;
    }

    // Update NoPcs
    currentRow.NoPcs = value;

    // --- CALCULATIONS ---
    // Ensure dimensions are numbers to avoid NaN
    const height = parseFloat(currentRow.Height) || 0;
    const width = parseFloat(currentRow.Width) || 0;
    const length = parseFloat(currentRow.Length) || 0;
    const avlQty = parseFloat(currentRow.AvlQty) || 0;

    // Calculate Selected Qty (Volume)
    // Formula: Pcs * (H/1000) * (W/1000) * L
    const calculatedQty = value * (height / 1000) * (width / 1000) * length;
    currentRow.SelectedQty = calculatedQty.toFixed(3);

    // Calculate Balances
    currentRow.BalancePieces = (availablePieces - value).toFixed(3);
    currentRow.BalanceAvailQty = (avlQty - calculatedQty).toFixed(3);

    // Update Array
    updatedTrans[index] = currentRow;

    setTimYardTran(updatedTrans);

    // Update Parent
    if (setTimYardTrans) {
      setTimYardTrans(updatedTrans);
    }
  };

  const columns = ["#", "Item", "Batch", "Avl. Qty", "Width", "Height", "Length", "No of Pcs", "Selected Qty", "Avl. Pcs", "Bal. Pcs", "Bal Avl Qty"];

  return (
    <div className={"table-fixed-head " + className}>
      <Table size="sm" responsive className="align-items-center table-flush">
        <thead className="thead-light">
          <tr className="border-top-secondary">
            {columns.map((col, idx) => (
              <th key={idx} className="f-light">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.isArray(timyardTran) && timyardTran.length > 0 ? (
            timyardTran.filter(item => item.AvlQty > 0).map((trx, filteredIndex) => {

              // Find index in original array to update state correctly
              const originalIndex = timyardTran.indexOf(trx);

              return (
                <tr key={trx.BatchNum ? trx.BatchNum : filteredIndex}>
                  <td>{filteredIndex + 1}</td>
                  <td>{trx.ItemCode}</td>
                  <td>{trx.BatchNum}</td>
                  <td>{parseFloat(trx.AvlQty).toFixed(3)}</td>
                  <td>{trx.Width}</td>
                  <td>{trx.Height}</td>
                  <td>{trx.Length}</td>
                  <td>
                    <Input
                      size="sm"
                      type="number"
                      value={trx.NoPcs}
                      onChange={(e) => handleNoPcsChange(originalIndex, trx, e.target.value)}
                      style={{ margin: "5px", width: "80px" }}
                    />
                  </td>
                  <td>{trx.SelectedQty}</td>
                  <td>{trx.AvailablePieces ? parseFloat(trx.AvailablePieces).toFixed(3) : 0}</td>
                  <td>{trx.BalancePieces}</td>
                  <td>{trx.BalanceAvailQty}</td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={columns.length} className="text-warning text-center">
                No records found!
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </div>
  );
};

export default TimYardTransTable;
