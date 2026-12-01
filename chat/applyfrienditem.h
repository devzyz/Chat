#ifndef APPLYFRIENDITEM_H
#define APPLYFRIENDITEM_H

#include <QWidget>
#include "userdata.h"
#include "listitembase.h"

namespace Ui {
class ApplyFriendItem;
}

// 展示一条收到的好友申请及其处理状态，待处理时提供审批入口。
class ApplyFriendItem : public ListItemBase {
    Q_OBJECT

public:
    /** @brief 初始化对象，用于展示一条好友申请及审批入口。 */
    explicit ApplyFriendItem(QWidget* parent = nullptr);
    /** @brief 释放本对象持有的界面或运行资源，Qt 子对象按所有权关系清理。 */
    ~ApplyFriendItem();
    // 绑定申请人的资料、申请说明和当前处理状态。
    void setInfo(std::shared_ptr<ApplyInfo> apply_info);
    // 待处理时显示审批按钮，处理后显示已添加或已拒绝的结果。
    void showAddBtn(bool bshow);
    // 返回申请列表用于排列此条目的建议尺寸。
    QSize sizeHint() const override;
    // 返回已绑定申请的申请人 UID。
    int getUid();

private:
    Ui::ApplyFriendItem* ui;
    // 当前item显示的，对应的好友申请信息
    std::shared_ptr<ApplyInfo> _apply_info;
    bool _added; // 是否已添加

signals:
    // 点击待处理申请的按钮时发出，页面据此打开审批对话框。
    void friendApprovalRequested(std::shared_ptr<ApplyInfo> apply_info);
};

#endif // APPLYFRIENDITEM_H
