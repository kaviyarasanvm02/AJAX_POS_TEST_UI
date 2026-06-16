import React, { useEffect, useState } from "react";
import { Button, Table, Spinner } from "reactstrap"; // Added Spinner
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrashCan } from "@fortawesome/free-solid-svg-icons";
import ItemsPopover from "./ItemsPopover";
import { systemCurrency, currencySymbols } from "../../../../config/config";
import { roundPrice } from "views/common-utils/calculations.util";

const ParkedTransactionsTable = ({ getParkedTrxs, deleteParkedTrx, resumeTrx, closeModal, className }) => {
  const [parkedTrxs, setParkedTrxs] = useState([]);
  const [popoverOpen, setPopoverOpen] = useState([]);

  // 1. ADD LOADING STATE
  const [isLoading, setIsLoading] = useState(true);

  const togglePopOver = (key) => {
    const isOpen = [...popoverOpen];
    isOpen[key] = !isOpen[key];
    setPopoverOpen(isOpen);
  }

  const handleDelete = async (id) => {
    setIsLoading(true); // Show loader while deleting
    await deleteParkedTrx(id);
    const trxs = await getParkedTrxs();
    setParkedTrxs(trxs);
    setIsLoading(false);
  }

  const handleResume = (id) => {
    resumeTrx(id);
    closeModal();
  }

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      setIsLoading(true); // Start Loading
      try {
        if (getParkedTrxs) {
          // 2. Fetch data asynchronously
          const trxs = await getParkedTrxs();
          if (isMounted) {
            setParkedTrxs(trxs);
          }
        }
      } catch (error) {
        console.error("Error loading parked transactions", error);
      } finally {
        if (isMounted) {
          setIsLoading(false); // Stop Loading regardless of success/error
        }
      }
    };

    fetchData();

    return () => { isMounted = false; };
  }, []);

  const columns = ["#", "Ref No", "Counter Id", "Customer Name", "Contact#", "Item Details", "Total", "Reason", "Resume", "Del."];

  // 3. SHOW SPINNER IF LOADING
  if (isLoading) {
    return (
      <div className="text-center p-5">
        <Spinner color="primary" style={{ width: '3rem', height: '3rem' }} />
        <h4 className="mt-3 text-muted">Loading Parked Transactions...</h4>
      </div>
    );
  }

  return (
    <div className={"table-fixed-head " + className}>
      <Table size="md" responsive className="align-items-center table-flush">
        <thead className="thead-light">
          <tr className="border-top-secondary">
            {columns.map((col, index) => (
              <th key={index} className="f-light">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.isArray(parkedTrxs) && parkedTrxs.length > 0 ? (
            parkedTrxs.map((trx, key) => (
              <tr key={trx.parkedTransactionId || key}>
                <td>{key + 1}</td>
                <td>{trx.transactionRefNum}</td>
                <td>{trx.storeCounterId}</td>
                <td>
                  <h5 className="mb-0 text-primary">
                    {trx.data.isOneTimeCustomer
                      ? (trx.data.oneTimeCustomerDetails.U_CODCntName || trx.data.oneTimeCustomerDetails.CardName)
                      : (trx.data.customer.CardName || "Not Selected")
                    }
                  </h5>
                </td>
                <td>
                  {trx.data.isOneTimeCustomer
                    ? (trx.data.oneTimeCustomerDetails.U_CODTlePhone || "-")
                    : (trx.data.customer.Cellular || "-")
                  }
                </td>
                <td className="font-weight-500">
                  <ItemsPopover
                    index={key}
                    label="Items Details"
                    title={"Items"}
                    isOpen={!!popoverOpen[key]}
                    items={trx.data.salesItems}
                    togglePopOver={() => togglePopOver(key)}
                  />
                </td>
                <td className="text-center">
                  {currencySymbols[systemCurrency]} {roundPrice(trx.data.parkedTransaction.TotalAmount)}
                </td>
                <td style={{ width: "30%", whiteSpace: "unset" }}>
                  {trx.data.parkedTransaction.parkReason}
                </td>
                <td>
                  <Button size="sm" color="success" onClick={() => handleResume(trx.parkedTransactionId)}>
                    Resume
                  </Button>
                </td>
                <td>
                  <span onClick={() => handleDelete(trx.parkedTransactionId)}>
                    <FontAwesomeIcon icon={faTrashCan} size={"lg"} className="text-danger cursor-pointer" />
                  </span>
                </td>
              </tr>
            ))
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

export default ParkedTransactionsTable;
